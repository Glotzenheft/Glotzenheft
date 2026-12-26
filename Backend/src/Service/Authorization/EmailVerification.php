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
use App\Model\Request\User\RequestEmailDto;
use App\Repository\AccountEmailRepository;
use Doctrine\DBAL\Exception\UniqueConstraintViolationException;
use Psr\Log\LoggerInterface;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Event\TerminateEvent;
use Symfony\Component\Mailer\Exception\TransportExceptionInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\DependencyInjection\Attribute\Target;
use Symfony\Component\HttpKernel\Exception\TooManyRequestsHttpException;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;

final readonly class EmailVerification
{
    /** @var \WeakMap<Request, array{?int, string, string, string}> */
    private \WeakMap $deliveries;

    public function __construct(
        private AccountEmailRepository $emails,
        private CredentialLimiter $limits,
        private UserPasswordHasherInterface $hasher,
        private AccountMailer $mailer,
        private LoggerInterface $logger,
        #[Target('email_code')] private RateLimiterFactoryInterface $limiter,
        #[Autowire('%kernel.secret%')] private string $secret,
    ) {
        $this->deliveries = new \WeakMap();
    }

    private function digest(int $id, string $address, string $code): string
    {
        if ($this->secret === '') {
            throw new \LogicException('A server secret is required for email verification.');
        }
        return hash_hmac('sha256', "add-email\0$id\0$address\0$code", $this->secret);
    }

    public function registrationDigest(string $id, string $name, string $address, string $code): string
    {
        if ($this->secret === '') {
            throw new \LogicException('A server secret is required for email verification.');
        }
        return hash_hmac('sha256', "register\0$id\0$name\0$address\0$code", $this->secret);
    }

    public function issueRegistration(Request $request, string $id, string $name, string $address, ?string $previous): string
    {
        if (!$this->limiter->create('signup-'.hash('sha256', $id))->consume()->isAccepted()) {
            throw new TooManyRequestsHttpException(600);
        }
        do {
            $code = sprintf('%06d', random_int(0, 999999));
            $digest = $this->registrationDigest($id, $name, $address, $code);
        } while ($digest === $previous);
        $allowed = $this->limiter->create('target-'.hash('sha256', $address))->consume()->isAccepted();
        if ($this->emails->taken($address) || !$allowed) {
            return bin2hex(random_bytes(32));
        }
        $this->deliveries[$request] = [null, $address, $code, $digest];
        return $digest;
    }

    public function request(User $user, RequestEmailDto $data, Request $request): int
    {
        $attempts = $this->limits->password($user->getUserIdentifier());
        if (!$this->hasher->isPasswordValid($user, $data->password)) {
            return 403;
        }
        $attempts->reset();
        $id = (int) $user->getId();
        $address = strtolower($data->email);
        if (!$this->limiter->create('account-'.$id)->consume()->isAccepted()) {
            throw new TooManyRequestsHttpException(600);
        }

        return $this->emails->locked($id, function (array $row) use ($id, $address, $request) {
            if (isset($row['address'])) {
                return 204;
            }
            do {
                $code = sprintf('%06d', random_int(0, 999999));
                $digest = $this->digest($id, $address, $code);
            } while ($digest === ($row['digest'] ?? null));
            // Keep pending state, retries and expiry identical even when no code may be sent.
            $allowed = $this->limiter->create('target-'.hash('sha256', $address))->consume()->isAccepted();
            if (!$this->emails->taken($address) && $allowed) {
                $this->deliveries[$request] = [$id, $address, $code, $digest];
            } else {
                // No six-digit code can satisfy this challenge, even if the address is later released.
                $digest = bin2hex(random_bytes(32));
            }
            $this->emails->issue($id, $address, $digest, time() + 600);
            return 204;
        });
    }

    // Keep SMTP latency and transport errors out of the response and the transaction.
    #[AsEventListener]
    public function deliver(TerminateEvent $event): void
    {
        $request = $event->getRequest();
        if (!isset($this->deliveries[$request])) {
            return;
        }
        [$id, $address, $code, $digest] = $this->deliveries[$request];
        unset($this->deliveries[$request]);
        if ($event->getResponse()->getStatusCode() !== ($id === null ? 202 : 204)
            || ($id !== null && ($this->emails->find($id)['digest'] ?? null) !== $digest)
            || $this->emails->taken($address)) {
            return;
        }
        try {
            $this->mailer->sendCode($address, $code);
        } catch (TransportExceptionInterface) {
            $this->logger->warning('Account verification email delivery failed.');
        }
    }

    public function verify(int $id, string $code): int
    {
        return $this->emails->locked($id, function (array $row) use ($id, $code) {
            if (!isset($row['pending']) || $row['expires_at'] <= time()) {
                $this->emails->consume($id);
                return 410;
            }
            if (!hash_equals($row['digest'], $this->digest($id, $row['pending'], $code))) {
                if ($row['failures'] >= 4) {
                    $this->emails->consume($id);
                    return 410;
                }
                $this->emails->fail($id);
                return 422;
            }
            try {
                $this->emails->consume($id, $row['pending']);
            } catch (UniqueConstraintViolationException) {
                $this->emails->consume($id);
                return 410;
            }
            return 204;
        });
    }
}
