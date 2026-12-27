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
use App\Tests\Integration\IntegrationTestTrait\TestUserTrait;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\HttpFoundation\Response;

class LoginTest extends WebTestCase
{
    use TestUserTrait;

    protected function setUp(): void
    {
        $this->setUpTestUserTrait();
    }
    public function testLogin(): void
    {
        // Arrange
        $loginData = [
            'username' => $this->username,
            'password' => $this->password,
        ];

        // Act
        $this->client->request('POST', '/api/login', [], [], ['CONTENT_TYPE' => 'application/json'], json_encode($loginData));
        $loginResponse = json_decode($this->client->getResponse()->getContent(), true);

        // Assert
        $this->assertResponseStatusCodeSame(Response::HTTP_OK, 'User login failed');
        self::assertArrayNotHasKey('token', $loginResponse);
        self::assertSame($this->user->getId(), $loginResponse['id']);

        echo PHP_EOL . 'User login successful.' . PHP_EOL;
    }

    private function loginRemembered(): void
    {
        $this->client->jsonRequest('POST', '/api/login', [
            'username' => $this->username, 'password' => $this->password, 'remember' => true,
        ]);
        self::assertResponseIsSuccessful();
    }

    public function testRestorationRotatesCookieAndRequiresFreshConfirmation(): void
    {
        $jar = $this->client->getCookieJar();
        $this->loginRemembered();
        $remember = $jar->get('GLOTZENREMEMBER', '/api');
        self::assertNotNull($remember);
        self::assertTrue($remember->isHttpOnly());
        self::assertEqualsWithDelta(time() + 30 * 86400, $remember->getExpiresTime(), 5);
        $this->client->request('GET', '/api/auth/sessions');
        self::assertResponseIsSuccessful();
        $list = json_decode($this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);
        self::assertCount(1, $list);
        self::assertTrue($list[0]['current']);
        self::assertSame((int) $remember->getExpiresTime(), $list[0]['rememberedUntil']);
        self::assertArrayNotHasKey('tokenHash', $list[0]);
        $old = $jar->get('MOCKSESSID', '/api');
        $jar->expire('MOCKSESSID', '/api');
        $this->client->request('GET', '/api/auth/me');
        self::assertResponseIsSuccessful();
        $new = $jar->get('GLOTZENREMEMBER', '/api');
        self::assertNotSame($remember->getValue(), $new->getValue());
        self::assertSame($remember->getExpiresTime(), $new->getExpiresTime());
        $restored = $jar->get('MOCKSESSID', '/api');
        $jar->set($old);
        $jar->set($remember);
        $this->client->request('GET', '/api/auth/me');
        self::assertResponseStatusCodeSame(401);

        $jar->set($restored);
        $jar->set($new);
        $this->client->jsonRequest('POST', '/api/user', ['new_password' => 'A new test password']);
        self::assertResponseStatusCodeSame(403);
        $this->client->jsonRequest('POST', '/api/auth/confirm', [
            'action' => 'change_password', 'current_password' => $this->password,
        ]);
        self::assertResponseStatusCodeSame(204);
        $this->client->jsonRequest('POST', '/api/user', ['new_password' => 'A new test password']);
        self::assertResponseIsSuccessful();
        $jar->set($new);
        $this->client->request('GET', '/api/auth/me');
        self::assertResponseStatusCodeSame(401);
    }

    public function testSeparateDevicesAndUniversalLogout(): void
    {
        $jar = $this->client->getCookieJar();
        $this->loginRemembered();
        $remember = $jar->get('GLOTZENREMEMBER', '/api');
        $first = $jar->get('MOCKSESSID', '/api');
        $jar->expire('GLOTZENREMEMBER', '/api');
        $jar->expire('MOCKSESSID', '/api');
        $this->loginUser();
        self::assertNull($jar->get('GLOTZENREMEMBER', '/api'));
        $second = $jar->get('MOCKSESSID', '/api');
        $this->client->request('GET', '/api/auth/sessions');
        $list = json_decode($this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);
        self::assertCount(2, $list);
        $remote = $list[0]['current'] ? $list[1] : $list[0];
        self::assertNotNull($remote['rememberedUntil']);
        $this->client->request('DELETE', '/api/auth/sessions/'.$remote['id']);
        self::assertResponseStatusCodeSame(204);
        $jar->set($first);
        $jar->set($remember);
        $this->client->request('GET', '/api/auth/me');
        self::assertResponseStatusCodeSame(401);
        $jar->set($second);
        $this->client->request('GET', '/api/auth/me');
        self::assertResponseIsSuccessful();
        $jar->expire('MOCKSESSID', '/api');
        $this->loginRemembered();
        $remember = $jar->get('GLOTZENREMEMBER', '/api');
        $this->client->request('DELETE', '/api/auth/sessions');
        self::assertResponseStatusCodeSame(204);
        $jar->set($second);
        $jar->set($remember);
        $this->client->request('GET', '/api/auth/me');
        self::assertResponseStatusCodeSame(401);
    }

    public function testRememberedLoginExpiresOnTheServer(): void
    {
        $this->loginRemembered();
        $this->client->getCookieJar()->expire('MOCKSESSID', '/api');
        $this->entityManager->getConnection()->executeStatement(
            'UPDATE browser_device SET expires_at = ? WHERE user_id = ?', [time() - 1, $this->user->getId()],
        );
        $this->client->request('GET', '/api/auth/me');
        self::assertResponseStatusCodeSame(401);
    }

    public function testSessionCookieAndLogout(): void
    {
        $this->loginUser();
        $cookie = $this->client->getCookieJar()->get('MOCKSESSID', '/api');
        self::assertNotNull($cookie);
        self::assertTrue($cookie->isHttpOnly());
        self::assertSame('lax', strtolower($cookie->getSameSite()));
        $this->client->request('GET', '/api/auth/check');
        self::assertResponseIsSuccessful();
        $this->client->request('POST', '/api/logout');
        self::assertResponseStatusCodeSame(204);
        $this->client->getCookieJar()->set($cookie);
        $this->client->request('GET', '/api/auth/check');
        self::assertResponseStatusCodeSame(401);
    }

    public function testExpirationAndActivity(): void
    {
        $this->loginUser();
        $session = $this->client->getRequest()->getSession();
        $earlier = time() - 1800;
        $session->set('active_at', $earlier);
        $session->save();

        $this->client->request('GET', '/api/auth/me');
        self::assertResponseIsSuccessful();
        self::assertSame($earlier, $this->client->getRequest()->getSession()->get('active_at'));
        $this->client->request('GET', '/api/auth/me', server: ['HTTP_X_USER_ACTIVITY' => '1']);
        self::assertResponseIsSuccessful();
        self::assertGreaterThan($earlier, $this->client->getRequest()->getSession()->get('active_at'));

        foreach (['active_at' => 3600, 'signed_in' => 86400] as $key => $limit) {
            $session = $this->client->getRequest()->getSession();
            $session->set($key, time() - $limit);
            $session->save();
            $this->client->request('GET', '/api/auth/me', server: ['HTTP_X_USER_ACTIVITY' => '1']);
            self::assertResponseStatusCodeSame(401);
            $this->loginUser();
            self::assertResponseIsSuccessful();
        }
    }

    public function testCsrfRequiredBeforeAnyMutation(): void
    {
        $this->loginUser();
        foreach (['/api/login', '/api/logout', '/api/register', '/api/register/confirm', '/api/user'] as $url) {
            foreach (['', 'wrong'] as $csrf) {
                $this->client->jsonRequest('POST', $url, [], ['HTTP_X_XSRF_TOKEN' => $csrf]);
                self::assertResponseStatusCodeSame(403);
            }
        }
        $this->client->request('POST', '/api/logout', server: ['HTTP_SEC_FETCH_SITE' => 'cross-site']);
        self::assertResponseStatusCodeSame(403);
        $this->client->request('GET', '/api/auth/me');
        self::assertResponseIsSuccessful();
    }

    public function testLoginWithInvalidCredentials(): void
    {
        // Arrange
        $invalidLoginData = [
            'username' => $this->username,
            'password' => '11111111',
        ];

        // Act
        $this->client->request('POST', '/api/login', [], [], ['CONTENT_TYPE' => 'application/json'], json_encode($invalidLoginData));

        // Assert
        $this->assertResponseStatusCodeSame(Response::HTTP_UNAUTHORIZED, 'Invalid credentials should not allow login');

        echo PHP_EOL . 'User login successfully failed due to invalid credentials.' . PHP_EOL;
    }

    public function tearDown(): void
    {
        if ($this->user instanceof User)
        {
            $managedUser = $this->entityManager->find(User::class, $this->user->getId());
            if ($managedUser)
            {
                $this->entityManager->remove($managedUser);
                $this->entityManager->flush();

                echo PHP_EOL . 'Testuser deleted.' . PHP_EOL;
            }
        }

        parent::tearDown();
    }
}
