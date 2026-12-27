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
use App\Repository\SecurityEventRepository;
use App\Model\Request\User\LoginRequestDto;
use App\Model\Request\User\MfaProofDto;
use App\Repository\AccountMfaRepository;
use App\Repository\UserRepository;
use DateTimeImmutable;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

final readonly class AuthorizationService
{
    // Do the password check for unknown usernames too.
    private const DUMMY_HASH = '$2y$12$wcxNrrbpwD32hQv.HbNfR.KhNMOIN6vMoqXpI84VOUzHOjimQP8Je';

    public function __construct(
        private EntityManagerInterface $entityManager,
        private UserRepository $users,
        private UserPasswordHasherInterface $passwordHasher,
        private CredentialLimiter $limits,
        private SecurityEventRepository $events,
        private AccountMfaRepository $factors,
        private MfaChallenges $challenges,
        private AuthenticatorCodes $codes,
    ) {}

    public function loginUser(LoginRequestDto $data, string $ip, string $channel): User|BlockedLogin|string|null
    {
        $this->limits->login($ip);
        $user = $this->users->findOneBy(['username' => $data->username]);
        $attempts = $this->limits->password($user?->getUsername() ?? $data->username);
        $candidate = $user ?? (new User())->setPassword(self::DUMMY_HASH);
        $correct = $this->passwordHasher->isPasswordValid($candidate, $data->password);
        if (!$correct || !$user?->getAccountStatus()->allowsLogin()) {
            if ($user !== null) {
                if ($correct && $user->getAccountStatus()->isBlocked()) {
                    $attempts->reset();
                    return $this->blocked($user, $channel);
                }
                $this->events->record((int) $user->getId(), SecurityEventType::LOGIN_FAILED, $correct ? 'inactive' : 'password', $channel);
            }
            return null;
        }

        $attempts->reset();
        if ($this->factors->find((int) $user->getId()) !== null) {
            return $this->challenges->create($user, $channel, $data->remember);
        }
        return $this->complete($user);
    }

    public function blocked(User $user, string $channel): BlockedLogin
    {
        $this->events->record((int) $user->getId(), SecurityEventType::LOGIN_FAILED, $user->getAccountStatus()->value, $channel);
        return new BlockedLogin($user);
    }

    public function afterVerifiedPasskey(User $user, bool $remember, bool $requireCode): User|string
    {
        return $requireCode ? $this->challenges->create($user, 'browser', $remember) : $this->complete($user);
    }

    /** @return array{user:User,remember:bool}|null */
    public function secondFactor(MfaProofDto $proof, string $ip, string $channel): ?array
    {
        $this->limits->login($ip);
        $state = $this->challenges->read($proof->challenge, $channel);
        if (!$state) {
            return null;
        }
        $id = $state['id'];
        return $this->factors->locked($id, $state['version'], function (?array $factor) use ($proof, $channel, $state, $id) {
            if (!$factor || !$this->challenges->read($proof->challenge, $channel)) {
                return null;
            }
            $user = $this->users->find($id);
            if (!$user || $user->getSessionVersion() !== $state['version']) {
                return null;
            }
            if (!$this->codes->consume($id, $factor, $proof->code)) {
                $this->events->record($id, SecurityEventType::LOGIN_FAILED, 'factor', $channel);
                return null;
            }
            $this->challenges->forget($proof->challenge);
            return ['user' => $this->complete($user), 'remember' => $state['remember']];
        });
    }

    private function complete(User $user): User
    {
        $user->setLastLogin(new DateTimeImmutable());
        $this->entityManager->flush();
        return $user;
    }
}
