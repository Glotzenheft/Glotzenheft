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

namespace App\Tests\Integration\AuthorizationController;

use App\Entity\User;
use App\Enum\AccountStatus;
use App\Enum\UserRole;
use Doctrine\ORM\EntityManagerInterface;
use Firebase\JWT\JWT;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

final class CurrentAccountTest extends WebTestCase
{
    private KernelBrowser $client;
    private EntityManagerInterface $em;
    private User $user;
    private const PASSWORD = 'Test password for current account';

    protected function setUp(): void
    {
        $this->client = self::createClient();
        $this->client->disableReboot();
        $this->em = self::getContainer()->get(EntityManagerInterface::class);
        $this->em->beginTransaction();
        $this->user = (new User())->setUsername(uniqid('konto_'))
            ->setTermsAccepted(true)->setTermsAcceptedAt(new \DateTimeImmutable());
        $this->user->setPassword(self::getContainer()->get(UserPasswordHasherInterface::class)
            ->hashPassword($this->user, self::PASSWORD));
        $this->em->persist($this->user);
        $this->em->flush();
    }

    protected function tearDown(): void
    {
        if (isset($this->em) && $this->em->getConnection()->isTransactionActive()) {
            $this->em->rollback();
        }
        parent::tearDown();
    }

    // KernelBrowser resets Doctrine between requests, even when reusing the kernel.
    private function managedUser(): User
    {
        $user = $this->em->find(User::class, $this->user->getId());
        self::assertInstanceOf(User::class, $user);

        return $user;
    }

    private function login(): string
    {
        $this->client->jsonRequest('POST', '/api/login', [
            'username' => $this->user->getUsername(), 'password' => self::PASSWORD,
        ]);
        self::assertResponseIsSuccessful();
        return json_decode($this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR)['token'];
    }

    private function requestAccount(string $token): void
    {
        $this->client->request('GET', '/api/auth/me', server: ['HTTP_AUTHORIZATION' => 'Bearer '.$token]);
    }

    public function testRoleChangesArePersistedAndVisibleOnlyAfterReauthentication(): void
    {
        $original = $this->login();
        $this->managedUser()->grantRole(UserRole::ADMIN);
        $this->em->flush();
        $this->em->clear();
        $this->requestAccount($original);
        self::assertResponseStatusCodeSame(401);

        $admin = $this->login();
        $this->requestAccount($admin);
        self::assertResponseIsSuccessful();
        self::assertTrue($this->client->getResponse()->headers->hasCacheControlDirective('no-store'));
        self::assertSame([
            'username' => $this->user->getUsername(), 'roles' => ['ROLE_USER', 'ROLE_ADMIN'], 'status' => 'active',
        ], json_decode($this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR));

        $this->managedUser()->revokeRole(UserRole::ADMIN);
        $this->em->flush();
        $this->requestAccount($admin);
        self::assertResponseStatusCodeSame(401);
    }

    public function testInactiveAccountsCannotLoginOrReuseTokens(): void
    {
        foreach ([AccountStatus::SUSPENDED, AccountStatus::DEACTIVATED, AccountStatus::PENDING_VERIFICATION] as $status) {
            $original = $this->login();
            $this->managedUser()->setAccountStatus($status);
            $this->em->flush();
            $this->client->jsonRequest('POST', '/api/login', [
                'username' => $this->user->getUsername(), 'password' => self::PASSWORD,
            ]);
            self::assertResponseStatusCodeSame(401);
            self::assertJsonStringEqualsJsonString('{"error":"Invalid credentials"}', $this->client->getResponse()->getContent());

            // Exercise the firewall checker independently of session version rejection.
            $current = JWT::encode([
                'sub' => $this->user->getId(), 'ver' => $this->managedUser()->getSessionVersion(), 'exp' => time() + 60,
            ], file_get_contents(dirname(__DIR__, 3).'/config/private.pem'), 'RS256');
            $this->requestAccount($current);
            self::assertResponseStatusCodeSame(401);
            $this->managedUser()->setAccountStatus(AccountStatus::ACTIVE);
            $this->em->flush();
            $this->requestAccount($original);
            self::assertResponseStatusCodeSame(401);
        }
    }
}
