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

namespace App\Service\User;

use App\Entity\User;
use App\Security\AccountActionVoter;
use App\Service\Authorization\CredentialLimiter;
use DateTimeImmutable;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpFoundation\Session\SessionInterface;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;
use Symfony\Component\Security\Core\Authentication\AuthenticationMethod;
use Symfony\Component\Security\Core\Authentication\Token\RememberMeToken;
use Symfony\Component\Security\Core\Authentication\Token\Storage\TokenStorageInterface;
use Symfony\Component\Security\Http\Authenticator\Token\PostAuthenticationToken;

final readonly class UserService
{
    public function __construct(
        private EntityManagerInterface $entityManager,
        private TokenStorageInterface $tokens,
        private CredentialLimiter $limits,
        private UserPasswordHasherInterface $passwordHasher,
    ) {}

    public function updateSfwMode(User $user, bool $enabled): void
    {
        $user->setSfwMode($enabled);
        $this->entityManager->flush();
    }

    public function deleteUser(User $user): void
    {
        $this->entityManager->wrapInTransaction(function () use ($user) {
            $this->entityManager->refresh($user, \Doctrine\DBAL\LockMode::PESSIMISTIC_WRITE);
            if (in_array('ROLE_ADMIN', $user->getRoles(), true)) {
                throw new \Symfony\Component\HttpKernel\Exception\ConflictHttpException();
            }
            $this->entityManager->remove($user);
        });
    }

    public function changePassword(User $user, string $new): void
    {
        $user->setPassword($this->passwordHasher->hashPassword($user, $new));
        $user->revokeSessions();
        $user->setUpdatedAt(new DateTimeImmutable());
        $this->entityManager->flush();
    }

    public function confirmAction(User $user, string $action, #[\SensitiveParameter] string $password, SessionInterface $session): bool
    {
        $token = $this->tokens->getToken();
        if (!$token || $token->getUser() !== $user) {
            return false;
        }
        $token->setAttribute(AccountActionVoter::CONFIRMATION, null);
        $attempts = $this->limits->password($user->getUserIdentifier());
        if (!$this->passwordHasher->isPasswordValid($user, $password)) {
            return false;
        }

        $attempts->reset();
        $session->migrate(true);
        if ($token instanceof RememberMeToken) {
            $token = new PostAuthenticationToken($user, $token->getFirewallName(), $user->getRoles());
            $this->tokens->setToken($token);
        }
        $now = time();
        $token->setAuthenticationProofs([AuthenticationMethod::PASSWORD => $now] + $token->getAuthenticationProofs());
        $token->setAttribute(AccountActionVoter::CONFIRMATION, [$action, $now]);

        return true;
    }
}
