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
use App\Service\Authorization\CredentialLimiter;
use DateTimeImmutable;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

final readonly class UserService
{
    public function __construct(
        private EntityManagerInterface $entityManager,
        private CredentialLimiter $limits,
        private UserPasswordHasherInterface $passwordHasher,
    ) {}

    public function updateSfwMode(User $user, bool $enabled): void
    {
        $user->setSfwMode($enabled);
        $this->entityManager->flush();
    }

    public function deleteUser(User $user, string $password): bool
    {
        if (!$this->confirmPassword($user, $password)) {
            return false;
        }

        $this->entityManager->remove($user);
        $this->entityManager->flush();

        return true;
    }

    public function changePassword(User $user, string $current, string $new): bool
    {
        if (!$this->confirmPassword($user, $current)) {
            return false;
        }

        $user->setPassword($this->passwordHasher->hashPassword($user, $new));
        $user->revokeSessions();
        $user->setUpdatedAt(new DateTimeImmutable());
        $this->entityManager->flush();

        return true;
    }

    private function confirmPassword(User $user, string $password): bool
    {
        $attempts = $this->limits->password($user->getUserIdentifier());
        if (!$this->passwordHasher->isPasswordValid($user, $password)) {
            return false;
        }

        $attempts->reset();

        return true;
    }
}
