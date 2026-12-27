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
use App\Model\Request\User\MfaManagementDto;
use App\Model\Request\User\MfaProofDto;
use App\Repository\AccountEmailRepository;
use App\Repository\AccountMfaRepository;
use App\Repository\SecurityEventRepository;
use App\Security\BrowserDevices;
use Doctrine\ORM\EntityManagerInterface;
use Psr\Log\LoggerInterface;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Event\TerminateEvent;
use Symfony\Component\Mailer\Exception\TransportExceptionInterface;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

final readonly class MfaManagement
{
    /** @var \WeakMap<Request, array{string,string}> */
    private \WeakMap $notices;

    public function __construct(
        private AccountMfaRepository $factors,
        private AccountEmailRepository $emails,
        private SecurityEventRepository $events,
        private MfaChallenges $challenges,
        private AuthenticatorCodes $codes,
        private CredentialLimiter $limits,
        private UserPasswordHasherInterface $hasher,
        private EntityManagerInterface $em,
        private DeviceSessions $sessions,
        private BrowserDevices $browsers,
        private AccountMailer $mailer,
        private LoggerInterface $logger,
    ) {
        $this->notices = new \WeakMap();
    }

    /** @return array{enabled:bool,remaining:int} */
    public function status(User $user): array
    {
        $factor = $this->factors->find((int) $user->getId());
        return ['enabled' => $factor !== null, 'remaining' => count($factor['recovery'] ?? [])];
    }

    /** @return array<string,mixed> */
    public function manage(User $user, MfaManagementDto $data, Request $request): array
    {
        $attempts = $this->limits->password($user->getUserIdentifier());
        if (!$this->hasher->isPasswordValid($user, $data->password)) {
            return ['status' => 403];
        }
        $attempts->reset();
        $id = (int) $user->getId();
        return $this->factors->locked($id, $user->getSessionVersion(), function (?array $factor) use ($id, $data, $user, $request) {
            if (($factor === null) !== ($data->action === 'enable')) {
                return ['status' => 409];
            }
            if ($data->action === 'disable' && in_array('ROLE_ADMIN', $user->getRoles(), true)) {
                return ['status' => 409];
            }
            if ($factor && !$this->codes->consume($id, $factor, $data->code)) {
                return ['status' => 403];
            }
            if ($data->action === 'disable') {
                $this->factors->remove($id);
                $this->changed($user, $request, SecurityEventType::MFA_DISABLED, 'Zwei-Faktor-Anmeldung deaktiviert');
                return ['status' => 200, 'enabled' => false];
            }
            if ($data->action === 'renew') {
                // Preserve the counter just advanced by the proof.
                $current = $this->factors->find($id, true);
                if (!$current) {
                    throw new \LogicException('Missing authenticator');
                }
                $codes = $this->codes->renew($id, $current['ciphertext'], $current['lastStep']);
                $this->changed($user, $request, SecurityEventType::RECOVERY_RENEWED, 'Wiederherstellungscodes erneuert');
                return ['status' => 200, 'codes' => $codes];
            }

            $setup = $this->codes->provision($id, $user->getUserIdentifier());
            $challenge = $this->challenges->create($user, $this->purpose($request), ciphertext: $setup['ciphertext']);
            return ['status' => 200, 'challenge' => $challenge, 'qr' => $setup['qr'], 'secret' => $setup['secret']];
        }) ?? ['status' => 409];
    }

    private function purpose(Request $request): string
    {
        return 'setup:'.$request->getSession()->get('device_id');
    }

    /** @return array<string,mixed> */
    public function confirm(User $user, MfaProofDto $data, Request $request): array
    {
        $id = (int) $user->getId();
        return $this->factors->locked($id, $user->getSessionVersion(), function (?array $factor) use ($id, $user, $request, $data) {
            $state = $this->challenges->read($data->challenge, $this->purpose($request));
            if (!$state || $state['id'] !== $id || $state['version'] !== $user->getSessionVersion() || !$state['ciphertext']) {
                return ['status' => 410];
            }
            $codes = $this->codes->activate($id, $state['ciphertext'], $data->code);
            if (!$codes) {
                return ['status' => 422];
            }
            $this->challenges->forget($data->challenge);
            $this->changed($user, $request, $factor ? SecurityEventType::MFA_REPLACED : SecurityEventType::MFA_ENABLED,
                $factor ? 'Authenticator gewechselt' : 'Zwei-Faktor-Anmeldung aktiviert');
            return ['status' => 200, 'codes' => $codes];
        }) ?? ['status' => 410];
    }

    public function changed(User $user, Request $request, SecurityEventType $event, string $message): void
    {
        $id = (int) $user->getId();
        $user->revokeSessions();
        $this->em->flush();
        $this->sessions->revoke($user, null);
        $request->getSession()->migrate(true);
        $this->browsers->login($request, $user, false);
        $this->events->record($id, $event);
        $address = $this->emails->find($id)['address'] ?? null;
        if (is_string($address)) {
            $this->notices[$request] = [$address, $message];
        }
    }

    #[AsEventListener]
    public function notify(TerminateEvent $event): void
    {
        $request = $event->getRequest();
        if (!isset($this->notices[$request]) || !$event->getResponse()->isSuccessful()) {
            return;
        }
        [$address, $message] = $this->notices[$request];
        unset($this->notices[$request]);
        try {
            $this->mailer->notifyChange($address, $message);
        } catch (TransportExceptionInterface) {
            $this->logger->warning('Security notification delivery failed.');
        }
    }
}
