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

namespace App\Tests\Integration\UserController;

use App\Entity\User;
use Firebase\JWT\JWT;
use App\Tests\Integration\IntegrationTestTrait\TestUserTrait;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

class ChangePasswordTest extends WebTestCase
{
    use TestUserTrait;

    protected function setUp(): void
    {
        $this->setUpTestUserTrait();
        $this->loginUser();
    }

    public function testChangePassword(): void
    {
        $headers = $this->getAuthHeaders();
        foreach (['POST', 'DELETE'] as $method) {
            $this->client->jsonRequest($method, '/api/user', [
                'current_password' => 'incorrect', 'new_password' => 'New Test Password 123!',
            ], $headers);
            self::assertResponseStatusCodeSame(403);
            $this->client->jsonRequest($method, '/api/user', [
                'security_question' => $this->user->getSecurityQuestion()->value,
                'security_answer' => $this->securityAnswer, 'new_password' => 'New Test Password 123!',
            ], $headers);
            self::assertResponseStatusCodeSame(422);
        }
        $this->client->request('GET', '/api/auth/check', server: $headers);
        self::assertResponseIsSuccessful();

        // Arrange
        $changePasswordData = [
            'current_password' => $this->password,
            'new_password' => 'New Test Password 123!',
        ];

        // Act
        $this->client->request(
            'POST',
            '/api/user',
            [],
            [],
            [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_Authorization' => 'Bearer ' . $this->token,
            ],
            json_encode($changePasswordData)
        );
        $changePasswordResponse = json_decode($this->client->getResponse()->getContent(), true);

        //Assert
        $this->assertResponseIsSuccessful('Password change failed');
        $this->assertEquals('Password successfully changed', $changePasswordResponse ?? '', 'Unexpected password change message');

        $this->client->request('GET', '/api/auth/check', server: $headers);
        self::assertResponseStatusCodeSame(401);
        $this->loginUser();
        self::assertResponseStatusCodeSame(401);
        $this->password = $changePasswordData['new_password'];
        $this->loginUser();
        self::assertResponseIsSuccessful();
        $this->client->request('GET', '/api/auth/check', server: $this->getAuthHeaders());
        self::assertResponseIsSuccessful();
    }

    public function testRevokesLegacyTokensForOnlyTheChangedAccount(): void
    {
        $other = (new User())->setUsername(uniqid('second_'))
            ->setPassword($this->user->getPassword())
            ->setTermsAccepted(true)->setTermsAcceptedAt(new \DateTimeImmutable());
        $this->entityManager->persist($other);
        $this->entityManager->flush();

        try {
            $key = file_get_contents(dirname(__DIR__, 3).'/config/private.pem');
            $legacy = static fn(User $user): array => ['HTTP_AUTHORIZATION' => 'Bearer '.JWT::encode([
                'sub' => $user->getId(), 'exp' => time() + 300,
            ], $key, 'RS256')];
            $previous = $legacy($this->user);
            $independent = $legacy($other);
            $this->client->request('GET', '/api/auth/check', server: $previous);
            self::assertResponseIsSuccessful();
            $this->client->jsonRequest('POST', '/api/user', [
                'current_password' => $this->password, 'new_password' => 'Updated test password',
            ], $this->getAuthHeaders());
            self::assertResponseIsSuccessful();

            $this->client->request('GET', '/api/auth/check', server: $previous);
            self::assertResponseStatusCodeSame(401);
            $this->client->request('GET', '/api/auth/check', server: $independent);
            self::assertResponseIsSuccessful();
        } finally {
            $this->removeUser($other);
        }
    }

    private function removeUser(User $user): void
    {
        $managed = $this->entityManager->find(User::class, $user->getId());
        if ($managed) {
            $this->entityManager->remove($managed);
            $this->entityManager->flush();
        }
    }

    protected function tearDown(): void
    {
        if (isset($this->user)) {
            $this->removeUser($this->user);
        }
        parent::tearDown();
    }
}
