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

namespace App\Tests\Integration\IntegrationTestTrait;

use App\Tests\Integration\BrowserSessionFixture;

use App\Entity\User;
use App\Enum\SecurityQuestions;
use DateTimeImmutable;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

trait TestUserTrait
{
    private User $user;
    private EntityManagerInterface $entityManager;
    private KernelBrowser $client;

    private string $securityAnswer = 'Grey';
    private string $username = 'testuser';
    private string $password = 'p123456677!';

    private bool $termsAccepted = true;

    public function setUpTestUserTrait(): void
    {
        $this->client = BrowserSessionFixture::prepare(static::createClient());
        $this->entityManager = static::getContainer()->get(EntityManagerInterface::class);
        $passwordHasher = static::getContainer()->get(UserPasswordHasherInterface::class);

        // Create test user object
        $user = $this->entityManager->getRepository(User::class)->findOneBy(['username' => $this->username]);

        if (!$user instanceof User)
        {
            $this->user = new User();
            $this->user->setUsername($this->username);

            $hashedPassword = $passwordHasher->hashPassword($this->user, $this->password);
            $hashedSecurityAnswer = $passwordHasher->hashPassword($this->user, $this->securityAnswer);

            $this->user->setPassword($hashedPassword);
            $this->user->setSecurityQuestion(SecurityQuestions::PET_COLOR);
            $this->user->setSecurityAnswer($hashedSecurityAnswer);
            $this->user->setTermsAccepted($this->termsAccepted);
            $this->user->setTermsAcceptedAt(new DateTimeImmutable());

            $this->entityManager->persist($this->user);
            $this->entityManager->flush();
        }
        else
        {
            $this->user = $user;
        }
    }

    private function loginUser(): void
    {
        $loginData = [
            'username' => $this->username,
            'password' => $this->password,
        ];

        $this->client->request('POST', '/api/login', [], [], ['CONTENT_TYPE' => 'application/json'], json_encode($loginData));
    }
}
