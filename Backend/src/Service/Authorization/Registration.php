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

use App\Entity\AccountEmail;
use App\Entity\User;
use App\Model\Request\User\ConfirmRegistrationDto;
use App\Model\Request\User\RegisterRequestDto;
use App\Repository\UserRepository;
use Doctrine\DBAL\Exception\UniqueConstraintViolationException;
use Doctrine\ORM\EntityManagerInterface;
use Psr\Cache\CacheItemPoolInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Exception\ServiceUnavailableHttpException;
use Symfony\Component\HttpKernel\Exception\TooManyRequestsHttpException;
use Symfony\Component\Lock\LockFactory;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

final readonly class Registration
{
    public function __construct(
        #[Autowire(service: 'cache.app')] private CacheItemPoolInterface $cache,
        private LockFactory $locks,
        private CredentialLimiter $limits,
        private EmailVerification $verification,
        private UserRepository $users,
        private \App\Repository\AdminRepository $admin,
        private EntityManagerInterface $em,
        private UserPasswordHasherInterface $hasher,
    ) {}

    private function allowed(?string $address, bool $checkInvitation = true): bool
    {
        $policy = $this->admin->policy();
        return !$policy['maintenance'] && match ($policy['registration']) {
            'open' => true,
            'verified' => (bool) $address,
            'invite' => $address && (!$checkInvitation || in_array(strtolower($address), explode("\n", $policy['invited']), true)),
            default => false,
        };
    }

    /** @return array{status: int, challenge?: string} */
    public function start(RegisterRequestDto $data, Request $request): array
    {
        $this->limits->registration($request->getClientIp() ?? 'unknown');
        if (!$this->allowed($data->email, false)) {
            return ['status' => 403];
        }
        if ($this->users->findOneBy(['username' => $data->username])) {
            return ['status' => 409];
        }
        $user = (new User())->setUsername($data->username);
        $hash = $this->hasher->hashPassword($user, $data->password);
        if ($data->email === null || $data->email === '') {
            $user->setPassword($hash)->setTermsAccepted(true)->setTermsAcceptedAt(new \DateTimeImmutable());
            $this->em->persist($user);
            try {
                $this->em->flush();
            } catch (UniqueConstraintViolationException) {
                return ['status' => 409];
            }
            return ['status' => 201];
        }
        $id = bin2hex(random_bytes(32));
        $this->issue($request, $id, [
            'name' => $data->username,
            'email' => strtolower($data->email),
            'passwordHash' => $hash,
            'acceptedAt' => time(),
        ]);
        return ['status' => 202, 'challenge' => $id];
    }

    private function key(string $id): string
    {
        return 'signup.'.hash('sha256', $id);
    }

    /** @param array<string,mixed> $state */
    private function issue(Request $request, string $id, array $state): void
    {
        $state['digest'] = $this->verification->issueRegistration(
            $request, $id, $state['name'], $state['email'], $state['digest'] ?? null, $this->allowed($state['email'])
        );
        $state['expires'] = time() + 600;
        $state['resendAt'] = time() + 60;
        $state['failures'] = 0;
        $this->save($id, $state);
    }

    /** @param array<string,mixed> $state */
    private function save(string $id, array $state): void
    {
        $item = $this->cache->getItem($this->key($id));
        $item->set($state)->expiresAt(new \DateTimeImmutable('@'.$state['expires']));
        if (!$this->cache->save($item)) {
            throw new ServiceUnavailableHttpException();
        }
    }

    public function confirm(ConfirmRegistrationDto $data, Request $request): int
    {
        $id = $data->challenge;
        $key = $this->key($id);
        $lock = $this->locks->createLock($key);
        if (!$lock->acquire(true)) {
            throw new ServiceUnavailableHttpException();
        }
        try {
            $state = $this->cache->getItem($key)->get();
            if (!is_array($state) || $state['expires'] <= time()) {
                return 410;
            }
            if (!$this->allowed($state['email'], false)) {
                return 403;
            }
            if ($data->resend) {
                $remaining = ($state['resendAt'] ?? 0) - time();
                if ($remaining > 0) {
                    throw new TooManyRequestsHttpException($remaining);
                }
                $this->limits->registration($request->getClientIp() ?? 'unknown');
                $this->issue($request, $id, $state);
                return 202;
            }
            $digest = $this->verification->registrationDigest($id, $state['name'], $state['email'], $data->code);
            $valid = hash_equals($state['digest'], $digest) && $this->allowed($state['email']);
            if (!$valid && ++$state['failures'] < 5) {
                $this->save($id, $state);
                return 422;
            }
            if (!$this->cache->deleteItem($key)) {
                throw new ServiceUnavailableHttpException();
            }
            if (!$valid) {
                return 410;
            }
            if ($this->users->findOneBy(['username' => $state['name']])) {
                return 409;
            }
            $user = (new User())->setUsername($state['name'])->setPassword($state['passwordHash'])
                ->setTermsAccepted(true)->setTermsAcceptedAt(new \DateTimeImmutable('@'.$state['acceptedAt']));
            $email = new AccountEmail();
            $email->user = $user;
            $email->address = $state['email'];
            $email->verifiedAt = time();
            // One ORM flush inserts both records atomically, including competing claims.
            $this->em->persist($user);
            $this->em->persist($email);
            try {
                $this->em->flush();
            } catch (UniqueConstraintViolationException) {
                return 410;
            }
            return 201;
        } finally {
            $lock->release();
        }
    }
}
