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
use App\Model\Request\User\LoginRequestDto;
use App\Model\Request\User\RegisterRequestDto;
use App\Repository\UserRepository;
use DateTimeImmutable;
use Doctrine\DBAL\Exception\UniqueConstraintViolationException;
use Doctrine\ORM\EntityManagerInterface;
use Firebase\JWT\JWT;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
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
        #[Autowire('%kernel.project_dir%/config/private.pem')]
        private string $privateKeyPath,
    ) {}

    public function registerUser(RegisterRequestDto $data, string $ip): bool
    {
        $this->limits->registration($ip);
        if ($this->users->findOneBy(['username' => $data->username])) {
            return false;
        }

        $user = new User();
        $user->setUsername($data->username);
        $user->setPassword($this->passwordHasher->hashPassword($user, $data->password));
        $user->setTermsAccepted($data->terms_accepted);
        $user->setTermsAcceptedAt(new DateTimeImmutable());
        $this->entityManager->persist($user);
        try {
            $this->entityManager->flush();
        } catch (UniqueConstraintViolationException) {
            // Another request registered the same name after the lookup.
            return false;
        }

        return true;
    }

    public function loginUser(LoginRequestDto $data, string $ip): ?string
    {
        $this->limits->login($ip);
        $user = $this->users->findOneBy(['username' => $data->username]);
        $attempts = $this->limits->password($user?->getUsername() ?? $data->username);
        $candidate = $user ?? (new User())->setPassword(self::DUMMY_HASH);
        if (!$this->passwordHasher->isPasswordValid($candidate, $data->password) || !$user?->getAccountStatus()->allowsLogin()) {
            return null;
        }

        $attempts->reset();
        $user->setLastLogin(new DateTimeImmutable());
        $this->entityManager->flush();
        $now = time();

        return JWT::encode([
            'sub' => $user->getId(),
            'username' => $user->getUsername(),
            'ver' => $user->getSessionVersion(),
            'iat' => $now,
            'exp' => $now + 28 * 86400,
        ], file_get_contents($this->privateKeyPath), 'RS256');
    }
}
