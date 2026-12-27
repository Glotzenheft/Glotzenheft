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
use App\Model\Request\User\ManageEmailDto;
use App\Repository\SecurityEventRepository;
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
    /** @var \WeakMap<Request, array{?int, string, string, string, string}> */
    private \WeakMap $deliveries;

    public function __construct(
        private AccountEmailRepository $emails,
        private CredentialLimiter $limits,
        private UserPasswordHasherInterface $hasher,
        private AccountMailer $mailer,
        private SecurityEventRepository $events,
        private LoggerInterface $logger,
        #[Target('email_code')] private RateLimiterFactoryInterface $limiter,
        #[Autowire('%kernel.secret%')] private string $secret,
    ) {
        $this->deliveries = new \WeakMap();
        $this->notices = new \WeakMap();
    }

    private function digest(int $id, string $address, string $code, string $purpose): string
    {
        if ($this->secret === '') {
            throw new \LogicException('A server secret is required for email verification.');
        }
        return hash_hmac('sha256', "$purpose-email\0$id\0$address\0$code", $this->secret);
    }

    public function registrationDigest(string $id, string $name, string $address, string $code): string
    {
        if ($this->secret === '') {
            throw new \LogicException('A server secret is required for email verification.');
        }
        return hash_hmac('sha256', "register\0$id\0$name\0$address\0$code", $this->secret);
    }

    public function issueRegistration(Request $request, string $id, string $name, string $address, ?string $previous, bool $eligible = true): string
    {
        if (!$this->limiter->create('signup-'.hash('sha256', $id))->consume()->isAccepted()) {
            throw new TooManyRequestsHttpException(600);
        }
        do {
            $code = sprintf('%06d', random_int(0, 999999));
            $digest = $this->registrationDigest($id, $name, $address, $code);
        } while ($digest === $previous);
        $allowed = $this->limiter->create('target-'.hash('sha256', $address))->consume()->isAccepted();
        if ($this->emails->taken($address) || !$allowed || !$eligible) {
            return bin2hex(random_bytes(32));
        }
        $this->deliveries[$request] = [null, $address, $code, $digest, 'register'];
        return $digest;
    }

    /** @var \WeakMap<Request, array{string, string}> */
    private \WeakMap $notices;

    private function passwordValid(User $user, string $password): bool
    {
        $attempts = $this->limits->password($user->getUserIdentifier());
        if (!$this->hasher->isPasswordValid($user, $password)) {
            return false;
        }
        $attempts->reset();
        return true;
    }

    public function request(User $user, RequestEmailDto $data, Request $request): int
    {
        if (!$this->passwordValid($user, $data->password)) {
            return 403;
        }
        $id = (int) $user->getId();
        $address = strtolower($data->email);
        return $this->emails->locked($id, function (array $row) use ($id, $address, $request) {
            if (($row['address'] ?? null) === $address) {
                return 422;
            }
            $purpose = !isset($row['address']) ? 'add' : ($row['require_email_code'] ? 'authorize_change' : 'change');
            return $this->issue($request, $id, $row, $address, $purpose);
        });
    }

    public function manage(User $user, ManageEmailDto $data, Request $request): int
    {
        if (!$this->passwordValid($user, $data->password)) {
            return 403;
        }
        $id = (int) $user->getId();
        return $this->emails->locked($id, function (array $row) use ($id, $data, $request) {
            if (($row['address'] ?? null) !== $data->current) {
                return 409;
            }
            if ($row['require_email_code']) {
                if ($data->action === 'protect') {
                    return 409;
                }
                return $this->issue($request, $id, $row, $row['address'], $data->action, true);
            }
            if ($data->action === 'relax') {
                return 409;
            }
            $this->finish($id, $data->action);
            $this->notices[$request] = [$row['address'], $data->action === 'remove' ? 'E-Mail-Adresse entfernt' : 'E-Mail-Schutz aktiviert'];
            return 204;
        });
    }

    private function finish(int $id, string $action): void
    {
        if ($action === 'remove') {
            $this->emails->remove($id);
            $this->events->record($id, SecurityEventType::EMAIL_REMOVED);
        } else {
            $protect = $action === 'protect';
            $this->emails->protect($id, $protect);
            $this->events->record($id, $protect ? SecurityEventType::EMAIL_PROTECTED : SecurityEventType::EMAIL_RELAXED);
        }
    }

    public function cancel(int $id): void
    {
        $this->emails->locked($id, function () use ($id) {
            $this->emails->consume($id);
        });
    }

    public function resend(int $id, Request $request): int
    {
        return $this->emails->locked($id, function (array $row) use ($id, $request) {
            if (!isset($row['pending']) || $row['expires_at'] <= time()) {
                return 410;
            }
            return $this->issue($request, $id, $row, $row['pending'], $row['purpose']);
        });
    }

    /** @param array<string,mixed> $row */
    private function issue(Request $request, int $id, array $row, string $target, string $purpose, bool $management = false): int
    {
        $same = ($row['pending'] ?? null) === $target && $row['purpose'] === $purpose;
        if ($same && ($wait = $row['expires_at'] - 540 - time()) > 0) {
            throw new TooManyRequestsHttpException($wait);
        }
        if (!$this->limiter->create('account-'.$id)->consume()->isAccepted()) {
            throw new TooManyRequestsHttpException(600);
        }
        $existing = in_array($purpose, ['authorize_change', 'remove', 'relax'], true);
        $recipient = $existing ? $this->confirmedAddress($row) : $target;
        do {
            $code = sprintf('%06d', random_int(0, 999999));
            $digest = $this->digest($id, $target, $code, $purpose);
        } while ($digest === ($row['digest'] ?? null));
        $allowed = $this->limiter->create('target-'.hash('sha256', $recipient))->consume()->isAccepted();
        if ($allowed && ($existing || !$this->emails->taken($target))) {
            $this->deliveries[$request] = [$id, $recipient, $code, $digest, $purpose];
        } else {
            $digest = bin2hex(random_bytes(32));
        }
        $this->emails->issue($id, $target, $digest, time() + 600, $purpose);
        return $management ? 202 : 204;
    }

    /** @param array<string,mixed> $row */
    private function confirmedAddress(array $row): string
    {
        if (!is_string($row['address'] ?? null)) {
            throw new \LogicException('This action requires a confirmed email address.');
        }
        return $row['address'];
    }

    #[AsEventListener]
    public function deliver(TerminateEvent $event): void
    {
        $request = $event->getRequest();
        if (isset($this->notices[$request]) && $event->getResponse()->isSuccessful()) {
            [$old, $subject] = $this->notices[$request];
            unset($this->notices[$request]);
            try {
                $this->mailer->notifyChange($old, $subject);
            } catch (TransportExceptionInterface) {
                $this->logger->warning('Account security notification delivery failed.');
            }
        }
        if (!isset($this->deliveries[$request])) {
            return;
        }
        [$id, $address, $code, $digest, $purpose] = $this->deliveries[$request];
        unset($this->deliveries[$request]);
        if (!$event->getResponse()->isSuccessful()
            || ($id !== null && ($this->emails->find($id)['digest'] ?? null) !== $digest)
            || (in_array($purpose, ['add', 'change', 'register'], true) && $this->emails->taken($address))) {
            return;
        }
        try {
            $this->mailer->sendCode($address, $code, $purpose);
        } catch (TransportExceptionInterface) {
            $this->logger->warning('Account verification email delivery failed.');
        }
    }

    public function verify(int $id, string $code, string $purpose, Request $request): int
    {
        return $this->emails->locked($id, function (array $row) use ($id, $code, $purpose, $request) {
            if (!isset($row['pending']) || $row['expires_at'] <= time()) {
                $this->emails->consume($id);
                return 410;
            }
            if ($row['purpose'] !== $purpose) {
                return 409;
            }
            if (!hash_equals($row['digest'], $this->digest($id, $row['pending'], $code, $purpose))) {
                if ($row['failures'] >= 4) {
                    $this->emails->consume($id);
                    return 410;
                }
                $this->emails->fail($id);
                return 422;
            }
            if ($purpose === 'authorize_change') {
                return $this->issue($request, $id, $row, $row['pending'], 'change');
            }
            if ($purpose === 'remove' || $purpose === 'relax') {
                $this->finish($id, $purpose);
                $this->notices[$request] = [$this->confirmedAddress($row), $purpose === 'remove' ? 'E-Mail-Adresse entfernt' : 'E-Mail-Schutz deaktiviert'];
                return 204;
            }
            try {
                $this->emails->consume($id, $row['pending']);
            } catch (UniqueConstraintViolationException) {
                $this->emails->consume($id);
                return 410;
            }
            if ($purpose === 'change') {
                $this->notices[$request] = [$this->confirmedAddress($row), 'E-Mail-Adresse geändert'];
            }
            $this->events->record($id, $purpose === 'change' ? SecurityEventType::EMAIL_CHANGED : SecurityEventType::EMAIL_LINKED);
            return 204;
        });
    }
}
