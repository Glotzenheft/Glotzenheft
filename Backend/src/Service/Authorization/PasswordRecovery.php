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
use App\Repository\AccountEmailRepository;
use App\Repository\BrowserDeviceRepository;
use App\Repository\MobileDeviceRepository;
use App\Service\User\UserService;
use Doctrine\DBAL\LockMode;
use Doctrine\ORM\EntityManagerInterface;
use Psr\Log\LoggerInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\DependencyInjection\Attribute\Target;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Event\TerminateEvent;
use Symfony\Component\HttpKernel\Exception\TooManyRequestsHttpException;
use Symfony\Component\Mailer\Exception\TransportExceptionInterface;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;

final readonly class PasswordRecovery
{
    /** @var \WeakMap<Request, array{string,?int}> */
    private \WeakMap $requests;
    /** @var \WeakMap<Request, string> */
    private \WeakMap $notices;

    public function __construct(
        private AccountEmailRepository $emails,
        private EntityManagerInterface $em,
        private UserService $users,
        private BrowserDeviceRepository $browsers,
        private MobileDeviceRepository $mobile,
        private AccountMailer $mailer,
        private LoggerInterface $logger,
        #[Target('recovery_ip')] private RateLimiterFactoryInterface $ip,
        #[Target('recovery_address')] private RateLimiterFactoryInterface $addresses,
        #[Target('email_code')] private RateLimiterFactoryInterface $deliveryLimit,
        #[Autowire('%env(PASSWORD_RESET_ORIGIN)%')] private string $origin,
    ) {
        $this->requests = new \WeakMap();
        $this->notices = new \WeakMap();
    }

    private function limit(Request $request, string $operation): void
    {
        $result = $this->ip->create($operation.':'.$request->getClientIp())->consume();
        if (!$result->isAccepted()) {
            throw new TooManyRequestsHttpException(max(1, $result->getRetryAfter()->getTimestamp() - time()));
        }
    }

    public function request(Request $request, string $email, ?int $target = null): void
    {
        $this->limit($request, 'request');
        // Do not consult account data before the generic response has been sent.
        $this->requests[$request] = [strtolower(trim($email)), $target];
    }

    #[AsEventListener]
    public function deliver(TerminateEvent $event): void
    {
        $request = $event->getRequest();
        [$address, $target] = $this->requests[$request] ?? [null, null];
        $notice = $this->notices[$request] ?? null;
        unset($this->requests[$request], $this->notices[$request]);
        if (!$event->getResponse()->isSuccessful()) {
            return;
        }
        try {
            if ($notice !== null) {
                $this->mailer->notifyChange($notice, 'Passwort zurückgesetzt');
            }
            if ($address === null) {
                return;
            }
            $key = hash('sha256', $address);
            if (!$this->addresses->create($key)->consume()->isAccepted()
                || !$this->deliveryLimit->create('recovery-'.$key)->consume()->isAccepted()) {
                return;
            }
            $origin = rtrim($this->origin, '/');
            if (!preg_match('~^(?:https://[a-z0-9.-]+|http://(?:localhost|127\.0\.0\.1))(?::[0-9]{1,5})?$~iD', $origin)) {
                $this->logger->error('Invalid password recovery origin.');
                return;
            }
            $token = bin2hex(random_bytes(32));
            if ($this->emails->issueReset($address, hash('sha256', $token), time(), $target)) {
                $this->mailer->sendPasswordReset($address, $origin.'/auth/recover#'.$token);
            }
        } catch (TransportExceptionInterface) {
            $this->logger->warning('Password recovery email delivery failed.');
        }
    }

    public function valid(Request $request, string $token): bool
    {
        $this->limit($request, 'check');
        return $this->emails->resetOwner(hash('sha256', $token)) !== null;
    }

    public function confirm(Request $request, string $token, #[\SensitiveParameter] string $password): ?int
    {
        $this->limit($request, 'confirm');
        $digest = hash('sha256', $token);
        $id = $this->emails->resetOwner($digest);
        if ($id === null) {
            return null;
        }
        return $this->emails->locked($id, function (array $row) use ($id, $digest, $password, $request): ?int {
            // Recheck after acquiring both locks: another tab may have used or replaced the link.
            if (($row['reset_digest'] ?? null) !== $digest || $row['reset_expires_at'] <= time()
                || !is_string($row['address'] ?? null) || !isset($row['verified_at'])) {
                return null;
            }
            $user = $this->em->find(User::class, $id, LockMode::PESSIMISTIC_WRITE);
            if (!$user || !$user->getAccountStatus()->allowsLogin() || $user->getSessionVersion() !== (int) $row['reset_version']) {
                return null;
            }
            $this->users->changePassword($user, $password);
            $this->emails->clearReset($id);
            $this->emails->consume($id);
            $this->browsers->revoke($user);
            $this->mobile->revoke($user, null);
            $this->notices[$request] = $row['address'];
            return $id;
        });
    }
}
