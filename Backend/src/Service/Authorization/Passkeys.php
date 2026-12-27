<?php
/*
This file is part of Glotzenheft.

Glotzenheft is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

Glotzenheft is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU General Public License for more details.

You should have received a copy of the GNU General Public License
along with this program.  If not, see <http://www.gnu.org/licenses/>.
*/

declare(strict_types=1);

namespace App\Service\Authorization;

use App\Entity\User;
use App\Enum\SecurityEventType;
use App\Model\Request\User\PasskeyManagementDto;
use App\Model\Request\User\PasskeyProofDto;
use App\Repository\AccountMfaRepository;
use App\Repository\PasskeyRepository;
use App\Repository\UserRepository;
use Doctrine\DBAL\Exception\UniqueConstraintViolationException;
use Psr\Cache\CacheItemPoolInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Exception\ServiceUnavailableHttpException;
use Symfony\Component\Lock\LockFactory;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;
use Symfony\Component\Serializer\SerializerInterface;
use Webauthn\AttestationStatement\AttestationStatementSupportManager;
use Webauthn\AuthenticatorAssertionResponse;
use Webauthn\AuthenticatorAssertionResponseValidator;
use Webauthn\AuthenticatorAttestationResponse;
use Webauthn\AuthenticatorAttestationResponseValidator;
use Webauthn\AuthenticatorSelectionCriteria;
use Webauthn\CeremonyStep\CeremonyStepManagerFactory;
use Webauthn\CredentialRecord;
use Webauthn\Denormalizer\WebauthnSerializerFactory;
use Webauthn\PublicKeyCredential;
use Webauthn\PublicKeyCredentialCreationOptions;
use Webauthn\PublicKeyCredentialDescriptor;
use Webauthn\PublicKeyCredentialParameters;
use Webauthn\PublicKeyCredentialRequestOptions;
use Webauthn\PublicKeyCredentialRpEntity;
use Webauthn\PublicKeyCredentialUserEntity;

final readonly class Passkeys
{
    private const RP = 'localhost';
    private const ORIGIN = 'http://localhost:4200';
    private SerializerInterface $serializer;
    private CeremonyStepManagerFactory $factory;

    public function __construct(
        private PasskeyRepository $keys,
        private UserRepository $users,
        private AccountMfaRepository $factors,
        private MfaManagement $mfa,
        private AuthenticatorCodes $codes,
        private CredentialLimiter $limits,
        private UserPasswordHasherInterface $hasher,
        private AuthorizationService $auth,
        private LockFactory $locks,
        #[Autowire(service: 'cache.app')] private CacheItemPoolInterface $cache,
    ) {
        $this->serializer = (new WebauthnSerializerFactory(AttestationStatementSupportManager::create()))->create();
        $this->factory = new CeremonyStepManagerFactory();
        $this->factory->setAllowedOrigins([self::ORIGIN]);
    }

    /** @return array<string,mixed> */
    public function list(User $user): array
    {
        $keys = $this->keys->all((int) $user->getId());
        $factor = $this->factors->find((int) $user->getId());
        return ['mfa' => $factor !== null, 'requirePasskeyCode' => $factor['requirePasskeyCode'] ?? true, 'keys' => array_map(
            static fn (array $key) => ['id' => $key['id'], 'label' => $key['label']], $keys
        )];
    }

    /** @return array<string,mixed> */
    public function options(Request $request, ?User $admin = null, string $purpose = ''): array
    {
        $this->limits->login($request->getClientIp() ?? 'unknown');
        return $this->issue($request, PublicKeyCredentialRequestOptions::create(
            random_bytes(32), self::RP, userVerification: 'required', timeout: 120000
        ), $admin, $purpose);
    }

    private function binding(Request $request, string $token, ?User $user): string
    {
        $purpose = $user ? 'create:'.$user->getId().':'.$user->getSessionVersion().':'.$request->getSession()->get('device_id') : 'login';
        if ($user && str_starts_with($request->getPathInfo(), '/api/admin/')) {
            $purpose = 'admin:'.$purpose.':'.$request->getSession()->getId();
        }
        return 'passkey.'.hash('sha256', $purpose.':'.$request->cookies->get('XSRF-TOKEN').':'.$token);
    }

    /** @return array<string,mixed> */
    private function issue(Request $request, PublicKeyCredentialRequestOptions|PublicKeyCredentialCreationOptions $options,
        ?User $user = null, string $label = ''): array
    {
        $token = bin2hex(random_bytes(32));
        $item = $this->cache->getItem($this->binding($request, $token, $user));
        $item->set([$options, $label])->expiresAfter(120);
        if (!$this->cache->save($item)) {
            throw new ServiceUnavailableHttpException();
        }
        $json = $this->serializer->serialize($options, 'json', ['skip_null_values' => true]);
        return ['status' => 200, 'token' => $token, 'options' => json_decode($json, true, flags: JSON_THROW_ON_ERROR)];
    }

    /** A discoverable credential has no known account at challenge issuance.
     * Serialize consumption by challenge, even across different accounts.
     * @return array{PublicKeyCredentialRequestOptions|PublicKeyCredentialCreationOptions|null,string}
     */
    private function take(Request $request, string $token, ?User $user = null): array
    {
        $key = $this->binding($request, $token, $user);
        $lock = $this->locks->createLock($key);
        if (!$lock->acquire()) {
            return [null, ''];
        }
        try {
            $item = $this->cache->getItem($key);
            if (!$item->isHit() || !$this->cache->deleteItem($key)) {
                return [null, ''];
            }
            return $item->get();
        } finally {
            $lock->release();
        }
    }

    /** @return array<string,mixed> */
    public function manage(User $user, Request $request, PasskeyManagementDto $data): array
    {
        $attempts = $this->limits->password($user->getUserIdentifier());
        if (!$this->hasher->isPasswordValid($user, $data->password)) {
            return ['status' => 403];
        }
        $attempts->reset();
        $id = (int) $user->getId();
        return $this->factors->locked($id, $user->getSessionVersion(), function (?array $factor) use ($id, $user, $request, $data) {
            $label = trim($data->label);
            $required = $data->requirePasskeyCode;
            if ((int) ($required !== null) + (int) ($data->remove !== '') + (int) ($label !== '') !== 1) {
                return ['status' => 422];
            }
            if ($required !== null && (!$factor || $factor['requirePasskeyCode'] === $required)) {
                return ['status' => 409];
            }
            if ($data->remove !== '' && !$this->keys->locked($id, $data->remove)) {
                return ['status' => 422];
            }
            if ($factor && !$this->codes->consume($id, $factor, $data->code)) {
                return ['status' => 403];
            }
            if ($required !== null) {
                $this->factors->requirePasskeyCode($id, $required);
                $this->mfa->changed($user, $request,
                    $required ? SecurityEventType::PASSKEY_CODE_ON : SecurityEventType::PASSKEY_CODE_OFF,
                    $required ? 'Zusätzlicher Code bei Passkey-Anmeldung aktiviert' : 'Zusätzlicher Code bei Passkey-Anmeldung deaktiviert');
                return ['status' => 200];
            }
            if ($data->remove !== '') {
                $this->keys->remove($id, $data->remove);
                $this->mfa->changed($user, $request, SecurityEventType::PASSKEY_REMOVED, 'Passkey entfernt');
                return ['status' => 200];
            }

            $exclude = [];
            $handle = random_bytes(32);
            foreach ($this->keys->all($id) as $key) {
                $record = $this->serializer->deserialize($key['credential'], CredentialRecord::class, 'json');
                $handle = $record->userHandle;
                $exclude[] = PublicKeyCredentialDescriptor::create('public-key', $record->publicKeyCredentialId);
            }
            $name = $user->getUserIdentifier();
            return $this->issue($request, PublicKeyCredentialCreationOptions::create(
                PublicKeyCredentialRpEntity::create(id: self::RP),
                PublicKeyCredentialUserEntity::create($name, $handle, $name),
                random_bytes(32), [PublicKeyCredentialParameters::createPk(-7), PublicKeyCredentialParameters::createPk(-257)],
                AuthenticatorSelectionCriteria::create(userVerification: 'required', residentKey: 'required'),
                'none', $exclude, 120000
            ), $user, $label);
        }) ?? ['status' => 409];
    }

    private function decode(string $json): ?PublicKeyCredential
    {
        try {
            $key = $this->serializer->deserialize($json, PublicKeyCredential::class, 'json');
            $client = $key->response->clientDataJSON;
            return !$client->crossOrigin && $client->origin === self::ORIGIN && $key->type === 'public-key' ? $key : null;
        } catch (\Throwable) {
            return null;
        }
    }

    public function confirm(User $user, Request $request, PasskeyProofDto $proof): int
    {
        $id = (int) $user->getId();
        return $this->factors->locked($id, $user->getSessionVersion(), function () use ($id, $user, $request, $proof) {
            [$options, $label] = $this->take($request, $proof->token, $user);
            if (!$options instanceof PublicKeyCredentialCreationOptions) {
                return 410;
            }
            $key = $this->decode($proof->credential);
            if (!$key || !$key->response instanceof AuthenticatorAttestationResponse) {
                return 422;
            }
            try {
                $record = AuthenticatorAttestationResponseValidator::create($this->factory->creationCeremony())
                    ->check($key->response, $options, self::RP);
            } catch (\Throwable) {
                return 422;
            }
            if (!hash_equals($record->publicKeyCredentialId, $key->rawId)) {
                return 422;
            }
            try {
                $this->keys->add($id, hash('sha256', $key->rawId), $label, $this->serializer->serialize($record, 'json'));
            } catch (UniqueConstraintViolationException) {
                return 409;
            }
            $this->mfa->changed($user, $request, SecurityEventType::PASSKEY_ADDED, 'Passkey hinzugefügt');
            return 200;
        }) ?? 410;
    }

    public function login(PasskeyProofDto $proof, Request $request, ?User $admin = null, string $purpose = ''): User|BlockedLogin|string|null
    {
        $this->limits->login($request->getClientIp() ?? 'unknown');
        [$options, $issuedPurpose] = $this->take($request, $proof->token, $admin);
        if (!$options instanceof PublicKeyCredentialRequestOptions || $issuedPurpose !== $purpose) {
            return null;
        }
        $key = $this->decode($proof->credential);
        if (!$key || !$key->response instanceof AuthenticatorAssertionResponse) {
            return null;
        }
        $hash = hash('sha256', $key->rawId);
        $id = $this->keys->owner($hash);
        $user = $id ? $this->users->find($id) : null;
        if (!$user || ($admin && $admin->getId() !== $id)) {
            return null;
        }
        $blocked = !$admin && $user->getAccountStatus()->isBlocked();
        $verify = function (?array $factor) use ($id, $hash, $key, $user, $options, $proof, $admin, $blocked) {
            $stored = $this->keys->locked($id, $hash);
            if (!$stored) {
                return null;
            }
            $record = $this->serializer->deserialize($stored, CredentialRecord::class, 'json');
            try {
                $updated = AuthenticatorAssertionResponseValidator::create($this->factory->requestCeremony())
                    ->check($record, $key->response, $options, self::RP, null);
            } catch (\Throwable) {
                return null;
            }
            $this->keys->update($hash, $this->serializer->serialize($updated, 'json'));
            if ($blocked) {
                return $this->auth->blocked($user, 'passkey');
            }
            if ($admin) {
                return $factor ? $user : null;
            }
            return $this->auth->afterVerifiedPasskey($user, $proof->remember, $factor !== null && $factor['requirePasskeyCode']);
        };
        return $blocked
            ? $this->factors->verifyBlockedPasskey($id, $user->getSessionVersion(), $user->getAccountStatus(), $verify)
            : $this->factors->locked($id, $user->getSessionVersion(), $verify);
    }
}
