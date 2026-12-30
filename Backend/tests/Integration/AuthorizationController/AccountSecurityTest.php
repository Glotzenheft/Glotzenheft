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

use App\Tests\Integration\BrowserSessionFixture;

use Firebase\JWT\JWT;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;

final class AccountSecurityTest extends WebTestCase
{
    private const PASSWORD = 'Test account password 123';

    public function testRegistrationValidatesInputAndRejectsDuplicateNames(): void
    {
        $client = BrowserSessionFixture::prepare(self::createClient());
        $account = ['username' => 'account_'.bin2hex(random_bytes(5)), 'password' => self::PASSWORD, 'terms_accepted' => true];
        $account['email'] = $account['username'].'@example.test';
        foreach ([
            ['email' => 'not-an-email'],
            ['username' => 'two words'], ['username' => str_repeat('a', 181)],
            ['terms_accepted' => false], ['terms_accepted' => 'false'],
            ['password' => 'short'], ['password' => str_repeat('a', 129)], ['password' => str_repeat(' ', 15)],
        ] as $invalid) {
            $client->jsonRequest('POST', '/api/register', $invalid + $account);
            self::assertResponseStatusCodeSame(422);
        }

        $client->jsonRequest('POST', '/api/register', $account + [
            'roles' => ['ROLE_ADMIN'], 'accountStatus' => 'suspended', 'account_status' => 'deactivated',
        ]);
        self::assertResponseStatusCodeSame(202);
        $challenge = json_decode($client->getResponse()->getContent(), true)['challenge'];
        $message = self::getMailerMessage();
        self::assertInstanceOf(\Symfony\Component\Mime\Email::class, $message);
        self::assertSame(1, preg_match('/[0-9]{6}/', $message->getTextBody(), $matches));
        $client->jsonRequest('POST', '/api/register/confirm', ['challenge' => $challenge, 'code' => $matches[0]]);
        self::assertResponseStatusCodeSame(201);
        $client->jsonRequest('POST', '/api/register', $account);
        self::assertResponseStatusCodeSame(409);
        $client->jsonRequest('POST', '/api/login', $account);
        self::assertResponseIsSuccessful();
        $client->request('GET', '/api/auth/me');
        self::assertResponseIsSuccessful();
        $profile = json_decode($client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);
        self::assertIsInt($profile['id']);
        self::assertSame('Standard', $profile['access']['plan']['name']);
        self::assertNull($profile['access']['planId']);
        unset($profile['access']);
        self::assertSame([
            'id' => $profile['id'], 'username' => $account['username'], 'roles' => ['ROLE_USER'], 'status' => 'active',
        ], $profile);
        $client->jsonRequest('POST', '/api/auth/confirm', ['action' => 'delete_account', 'current_password' => self::PASSWORD]);
        self::assertResponseStatusCodeSame(204);
        $client->jsonRequest('DELETE', '/api/user', ['confirm_deletion' => true]);
        self::assertResponseIsSuccessful();
    }

    public function testAccountLimitSurvivesNewRequestsAndDifferentAddresses(): void
    {
        $client = BrowserSessionFixture::prepare(self::createClient());
        $name = 'unknown_'.bin2hex(random_bytes(6));
        for ($i = 1; $i <= 6; ++$i) {
            $client->jsonRequest('POST', '/api/login', [
                'username' => $i % 2 ? $name : strtoupper($name),
                'password' => 'incorrect',
            ], ['REMOTE_ADDR' => '192.0.2.'.$i]);
            self::assertResponseStatusCodeSame($i <= 5 ? 401 : 429);
        }
        self::assertResponseHasHeader('Retry-After');
    }

    public function testIpLimitAppliesAcrossAccounts(): void
    {
        $client = BrowserSessionFixture::prepare(self::createClient());
        $factory = self::getContainer()->get('limiter.login_ip');
        self::assertInstanceOf(RateLimiterFactoryInterface::class, $factory);
        $limit = $factory->create('192.0.2.200');
        $limit->reset();
        $limit->consume(60);
        $client->jsonRequest('POST', '/api/login', ['username' => 'another', 'password' => 'incorrect'], ['REMOTE_ADDR' => '192.0.2.200']);
        self::assertResponseStatusCodeSame(429);
        self::assertResponseHasHeader('Retry-After');
        $limit->reset();
    }

    public function testExpiredSignatureIsRejected(): void
    {
        $client = BrowserSessionFixture::prepare(self::createClient());
        $token = JWT::encode(['sub' => 1, 'exp' => time() - 60], file_get_contents(dirname(__DIR__, 3).'/config/private.pem'), 'RS256');
        $client->request('GET', '/api/auth/check', server: ['HTTP_AUTHORIZATION' => 'Bearer '.$token]);
        self::assertResponseStatusCodeSame(401);
        self::assertJsonStringEqualsJsonString('{"error":"Unsupported credentials"}', $client->getResponse()->getContent());
    }
}
