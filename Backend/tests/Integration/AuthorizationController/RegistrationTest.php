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

use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\Mime\Email;

class RegistrationTest extends WebTestCase
{
    private KernelBrowser $client;

    private string $username;
    private string $password = 'testDeletePassword123!';

    protected function setUp(): void
    {
        $this->client = BrowserSessionFixture::prepare(static::createClient());
        $this->username = uniqid('signup_');
        $this->client->setServerParameter('REMOTE_ADDR', '192.0.2.'.random_int(10, 190));
    }

    private function code(): string
    {
        $messages = self::getMailerMessages();
        $message = end($messages);
        self::assertInstanceOf(Email::class, $message);
        self::assertSame($this->username.'@example.test', $message->getTo()[0]->getAddress());
        self::assertSame(1, preg_match('/[0-9]{6}/', $message->getTextBody(), $match));
        return $match[0];
    }

    private function start(?string $name = null): string
    {
        $this->client->jsonRequest('POST', '/api/register', [
            'email' => strtoupper($this->username).'@example.test',
            'username' => $name ?? $this->username,
            'password' => $this->password,
            'terms_accepted' => true,
        ]);
        self::assertResponseStatusCodeSame(202);
        $response = json_decode($this->client->getResponse()->getContent(), true);
        self::assertSame(['challenge'], array_keys($response));
        return $response['challenge'];
    }

    public function testOptionalEmailCreatesAnImmediatelyUsableAccount(): void
    {
        $credentials = ['username' => $this->username, 'password' => $this->password];
        $this->client->jsonRequest('POST', '/api/register', $credentials + ['terms_accepted' => true]);
        self::assertResponseStatusCodeSame(201);
        self::assertEmailCount(0);
        $this->client->jsonRequest('POST', '/api/login', $credentials);
        self::assertResponseIsSuccessful();
        $this->client->request('GET', '/api/auth/email');
        self::assertJsonStringEqualsJsonString('{"address":null,"pending":null,"purpose":null,"protected":false,"retryAfter":0}', $this->client->getResponse()->getContent());
    }

    public function testEmptyEmailSkipsVerification(): void
    {
        $this->client->jsonRequest('POST', '/api/register', [
            'username' => $this->username, 'password' => $this->password, 'terms_accepted' => true, 'email' => '',
        ]);
        self::assertResponseStatusCodeSame(201);
        self::assertEmailCount(0);
    }

    private function allowResend(string $challenge): void
    {
        $cache = static::getContainer()->get('cache.app');
        $item = $cache->getItem('signup.'.hash('sha256', $challenge));
        $state = $item->get();
        $state['resendAt'] = time() - 1;
        $cache->save($item->set($state));
    }

    public function testRegistration(): void
    {
        $challenge = $this->start();
        $first = $this->code();
        $this->client->jsonRequest('POST', '/api/login', [
            'username' => $this->username,
            'password' => $this->password,
        ]);
        self::assertResponseStatusCodeSame(401);
        $this->client->jsonRequest('POST', '/api/register/confirm', ['challenge' => $challenge, 'resend' => true]);
        self::assertResponseStatusCodeSame(429);
        self::assertResponseHasHeader('Retry-After');
        self::assertEmailCount(1);
        $this->allowResend($challenge);
        $this->client->jsonRequest('POST', '/api/register/confirm', ['challenge' => $challenge, 'resend' => true]);
        self::assertResponseStatusCodeSame(202);
        $code = $this->code();
        self::assertNotSame($first, $code);
        foreach ([[$first, 422], [$code, 201], [$code, 410]] as [$value, $status]) {
            $this->client->jsonRequest('POST', '/api/register/confirm', ['challenge' => $challenge, 'code' => $value]);
            self::assertResponseStatusCodeSame($status);
        }
        $db = static::getContainer()->get(EntityManagerInterface::class)->getConnection();
        self::assertSame($this->username.'@example.test', $db->fetchOne(
            'SELECT address FROM account_email JOIN user ON user.id = user_id WHERE username = ? AND verified_at IS NOT NULL',
            [$this->username]));
        $before = count(self::getMailerMessages());
        $other = $this->start($this->username.'_other');
        self::assertEmailCount($before);
        $this->allowResend($other);
        $this->client->jsonRequest('POST', '/api/register/confirm', ['challenge' => $other, 'resend' => true]);
        self::assertResponseStatusCodeSame(202);
        self::assertEmailCount($before);
        $this->client->jsonRequest('POST', '/api/register/confirm', ['challenge' => $other, 'code' => $code]);
        self::assertResponseStatusCodeSame(422);
    }

    public function testTwoPendingRegistrationsCannotClaimTheSameEmail(): void
    {
        $first = $this->start();
        $firstCode = $this->code();
        $second = $this->start($this->username.'_other');
        $secondCode = $this->code();
        foreach ([[$first, $firstCode, 201], [$second, $secondCode, 410]] as [$challenge, $code, $status]) {
            $this->client->jsonRequest('POST', '/api/register/confirm', compact('challenge', 'code'));
            self::assertResponseStatusCodeSame($status);
        }
        $db = static::getContainer()->get(EntityManagerInterface::class)->getConnection();
        self::assertFalse($db->fetchOne('SELECT id FROM user WHERE username = ?', [$this->username.'_other']));
    }

    public function testUnavailableChallengeCannotCreateAnAccount(): void
    {
        $challenge = $this->start();
        $code = $this->code();
        $cache = static::getContainer()->get('cache.app');
        $entry = $cache->getItem('signup.'.hash('sha256', $challenge));
        $state = $entry->get();
        self::assertNotSame($this->password, $state['passwordHash']);
        self::assertNotSame($code, $state['digest']);
        $state['expires'] = time() - 1;
        $cache->save($entry->set($state));
        $this->client->jsonRequest('POST', '/api/register/confirm', compact('challenge', 'code'));
        self::assertResponseStatusCodeSame(410);
        $this->client->jsonRequest('POST', '/api/register/confirm', ['challenge' => $challenge, 'resend' => true]);
        self::assertResponseStatusCodeSame(410);
    }

    public function testFiveFailuresInvalidateTheChallenge(): void
    {
        $challenge = $this->start();
        $code = $this->code();
        $wrong = $code === '000000' ? '000001' : '000000';
        foreach ([422, 422, 422, 422, 410, 410] as $i => $status) {
            $this->client->jsonRequest('POST', '/api/register/confirm', [
                'challenge' => $challenge, 'code' => $i === 5 ? $code : $wrong,
            ]);
            self::assertResponseStatusCodeSame($status);
        }
    }

    public function tearDown(): void
    {
        if (isset($this->username)) {
            $db = static::getContainer()->get(EntityManagerInterface::class)->getConnection();
            $db->executeStatement('DELETE FROM user WHERE username IN (?, ?)', [$this->username, $this->username.'_other']);
        }

        parent::tearDown();
    }
}
