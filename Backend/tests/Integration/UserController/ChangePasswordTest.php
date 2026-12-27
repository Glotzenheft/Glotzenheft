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

    private function confirmPasswordChange(): void
    {
        $this->client->jsonRequest('POST', '/api/auth/confirm', [
            'action' => 'change_password', 'current_password' => $this->password,
        ]);
        self::assertResponseStatusCodeSame(204);
    }

    public function testConfirmationIsExplicitAndBoundToOneAction(): void
    {
        $this->client->jsonRequest('POST', '/api/auth/confirm', [
            'action' => 'change_password', 'security_question' => 'ignored', 'security_answer' => 'ignored',
        ]);
        self::assertResponseStatusCodeSame(422);
        $this->client->jsonRequest('POST', '/api/auth/confirm', [
            'action' => 'unsupported', 'current_password' => $this->password,
        ]);
        self::assertResponseStatusCodeSame(422);
        $this->client->jsonRequest('POST', '/api/auth/confirm', [
            'action' => 'change_password', 'current_password' => 'incorrect',
        ]);
        self::assertResponseStatusCodeSame(403);
        $this->client->jsonRequest('POST', '/api/user', ['new_password' => 'New Test Password 123!']);
        self::assertResponseStatusCodeSame(403);
        self::assertJsonStringEqualsJsonString('{"error":"reauthentication_required"}', $this->client->getResponse()->getContent());
        $original = $this->client->getCookieJar()->get('MOCKSESSID', '/api');
        $this->confirmPasswordChange();
        self::assertNotSame($original->getValue(), $this->client->getCookieJar()->get('MOCKSESSID', '/api')->getValue());
        $this->client->jsonRequest('DELETE', '/api/user', ['confirm_deletion' => true]);
        self::assertResponseStatusCodeSame(403);
        $this->client->request('GET', '/api/auth/me');
        self::assertResponseIsSuccessful();
    }

    public function testExpiredPasswordProofRequiresReauthentication(): void
    {
        $this->confirmPasswordChange();
        $session = $this->client->getRequest()->getSession();
        $token = unserialize($session->get('_security_api'));
        $past = time() - 301;
        $token->setAuthenticationProofs(['pwd' => $past]);
        $token->setAttribute('account_confirmation', ['change_password', $past]);
        $session->set('_security_api', serialize($token));
        $session->save();
        $this->client->jsonRequest('POST', '/api/user', ['new_password' => 'New Test Password 123!']);
        self::assertResponseStatusCodeSame(403);
        self::assertJsonStringEqualsJsonString('{"error":"reauthentication_required"}', $this->client->getResponse()->getContent());
    }

    public function testChangePassword(): void
    {
        $this->confirmPasswordChange();
        $changePasswordData = ['new_password' => 'New Test Password 123!'];
        $this->client->jsonRequest('POST', '/api/user', $changePasswordData);
        $changePasswordResponse = json_decode($this->client->getResponse()->getContent(), true);

        //Assert
        $this->assertResponseIsSuccessful('Password change failed');
        $this->assertEquals('Password successfully changed', $changePasswordResponse ?? '', 'Unexpected password change message');

        $this->client->request('GET', '/api/auth/check');
        self::assertResponseStatusCodeSame(401);
        $this->loginUser();
        self::assertResponseStatusCodeSame(401);
        $this->password = $changePasswordData['new_password'];
        $this->loginUser();
        self::assertResponseIsSuccessful();
        $this->client->request('GET', '/api/auth/check');
        self::assertResponseIsSuccessful();
    }

    public function testRevokesSessionsForOnlyTheChangedAccount(): void
    {
        $other = (new User())->setUsername(uniqid('second_'))
            ->setPassword($this->user->getPassword())
            ->setTermsAccepted(true)->setTermsAcceptedAt(new \DateTimeImmutable());
        $this->entityManager->persist($other);
        $this->entityManager->flush();

        try {
            $jar = $this->client->getCookieJar();
            $first = $jar->get('MOCKSESSID', '/api');
            $jar->expire('MOCKSESSID', '/api');
            $this->client->jsonRequest('POST', '/api/login', ['username' => $other->getUsername(), 'password' => $this->password]);
            self::assertResponseIsSuccessful();
            $independent = $jar->get('MOCKSESSID', '/api');
            $jar->expire('MOCKSESSID', '/api');
            $this->loginUser();
            self::assertResponseIsSuccessful();
            $this->confirmPasswordChange();
            $this->client->jsonRequest('POST', '/api/user', [
                'new_password' => 'Updated test password',
            ]);
            self::assertResponseIsSuccessful();

            $jar->set($first);
            $this->client->request('GET', '/api/auth/check');
            self::assertResponseStatusCodeSame(401);
            $jar->set($independent);
            $this->client->request('GET', '/api/auth/check');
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
