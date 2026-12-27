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

use App\Entity\User;
use App\Repository\SecurityEventRepository;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

final class PasswordRecoveryTest extends WebTestCase
{
    private KernelBrowser $client;
    private EntityManagerInterface $em;
    private User $user;
    private string $email;
    private const NEW_PASSWORD = 'A new long password just for tests';
    private const PASSWORD = 'Test password for current account';

    protected function setUp(): void
    {
        $this->client = BrowserSessionFixture::prepare(self::createClient());
        $this->client->disableReboot();
        $this->em = self::getContainer()->get(EntityManagerInterface::class);
        $this->em->beginTransaction();
        $this->user = (new User())->setUsername(uniqid('konto_'))
            ->setTermsAccepted(true)->setTermsAcceptedAt(new \DateTimeImmutable());
        $this->user->setPassword(self::getContainer()->get(UserPasswordHasherInterface::class)
            ->hashPassword($this->user, self::PASSWORD));
        $this->em->persist($this->user);
        $this->em->flush();
        $this->client->setServerParameter('REMOTE_ADDR', '2001:db8::'.bin2hex(random_bytes(2)));
        $this->email = $this->user->getUsername().'@example.test';
        $this->em->getConnection()->insert('account_email', [
            'user_id' => $this->user->getId(), 'address' => $this->email, 'verified_at' => time(), 'failures' => 0,
        ]);
    }

    protected function tearDown(): void
    {
        if (isset($this->em) && $this->em->getConnection()->isTransactionActive()) {
            $this->em->rollback();
        }
        parent::tearDown();
    }

    private function requestLink(string $email): void
    {
        $this->client->jsonRequest('POST', '/api/password-reset/request', compact('email'));
        self::assertResponseStatusCodeSame(202);
        self::assertSame('', $this->client->getResponse()->getContent());
        self::assertTrue($this->client->getResponse()->headers->hasCacheControlDirective('no-store'));
    }

    private function token(): string
    {
        $this->requestLink(strtoupper($this->email));
        $messages = self::getMailerMessages();
        $mail = end($messages);
        self::assertInstanceOf(\Symfony\Component\Mime\Email::class, $mail);
        self::assertSame($this->email, $mail->getTo()[0]->getAddress());
        self::assertSame(1, preg_match('~/auth/recover#([a-f0-9]{64})~', $mail->getTextBody(), $matches));
        return $matches[1];
    }

    private function confirm(string $token, int $status, string $password = self::NEW_PASSWORD): void
    {
        $this->client->jsonRequest('POST', '/api/password-reset/confirm', ['token' => $token, 'new_password' => $password]);
        self::assertResponseStatusCodeSame($status);
    }

    public function testNoDisclosureAndNoDeliveryToUnknownOrUnconfirmedAddresses(): void
    {
        $this->requestLink('unknown-'.$this->email);
        $this->em->getConnection()->update('account_email', ['verified_at' => null], ['address' => $this->email]);
        $this->requestLink($this->email);
        self::assertEmailCount(0);
    }

    public function testSuspendedAccountsReceiveNoLink(): void
    {
        $this->user->setAccountStatus(\App\Enum\AccountStatus::SUSPENDED);
        $this->em->flush();
        $this->requestLink($this->email);
        self::assertEmailCount(0);
    }

    public function testRequestsRequireCsrfAndRespectTheIpLimit(): void
    {
        $this->client->jsonRequest('POST', '/api/password-reset/request', ['email' => $this->email], ['HTTP_X_XSRF_TOKEN' => '']);
        self::assertResponseStatusCodeSame(403);
        for ($i = 0; $i < 20; ++$i) {
            $this->requestLink('unknown-'.$this->email);
        }
        $this->client->jsonRequest('POST', '/api/password-reset/request', ['email' => $this->email]);
        self::assertResponseStatusCodeSame(429);
        self::assertTrue($this->client->getResponse()->headers->has('Retry-After'));
        self::assertEmailCount(0);
    }

    public function testPreviewAndInvalidPasswordDoNotConsumeLinkButSuccessfulResetDoes(): void
    {
        $token = $this->token();
        $this->requestLink($this->email);
        self::assertEmailCount(1);
        $digest = $this->em->getConnection()->fetchOne('SELECT reset_digest FROM account_email WHERE address = ?', [$this->email]);
        self::assertSame(hash('sha256', $token), $digest);
        for ($i = 0; $i < 2; ++$i) {
            $this->client->jsonRequest('POST', '/api/password-reset/check', compact('token'));
            self::assertResponseStatusCodeSame(204);
        }
        $this->confirm($token, 422, 'short');
        $this->confirm(str_repeat('0', 64), 410);
        $this->confirm($token, 204);
        $this->confirm($token, 410);
        self::assertEmailCount(2);
        $messages = self::getMailerMessages();
        self::assertStringContainsString('Passwort zurückgesetzt', end($messages)->getSubject());
        self::assertStringNotContainsString($token, end($messages)->getTextBody());
        self::assertSame('password_changed', self::getContainer()->get(SecurityEventRepository::class)->recent($this->user)[0]['type']);
        $this->client->request('GET', '/api/auth/me');
        self::assertResponseStatusCodeSame(401);
        foreach ([self::PASSWORD => 401, self::NEW_PASSWORD => 200] as $password => $expected) {
            $this->client->jsonRequest('POST', '/api/login', ['username' => $this->user->getUsername(), 'password' => $password]);
            self::assertResponseStatusCodeSame($expected);
        }
    }

    public function testExpiredReplacedAndRevokedLinks(): void
    {
        $token = $this->token();
        $db = $this->em->getConnection();
        $db->update('account_email', ['reset_expires_at' => time() - 1], ['address' => $this->email]);
        $this->confirm($token, 410);
        $emails = self::getContainer()->get(\App\Repository\AccountEmailRepository::class);
        self::assertTrue($emails->issueReset($this->email, hash('sha256', $token), time() - 61));
        $next = bin2hex(random_bytes(32));
        self::assertTrue($emails->issueReset($this->email, hash('sha256', $next), time()));
        $this->confirm($token, 410);
        $db->executeStatement('UPDATE user SET session_version = session_version + 1 WHERE id = ?', [$this->user->getId()]);
        $this->confirm($next, 410);
    }

    public function testAddressChangeInvalidatesExistingLink(): void
    {
        $token = $this->token();
        self::getContainer()->get(\App\Repository\AccountEmailRepository::class)->consume((int) $this->user->getId(), 'new-'.$this->email);
        $this->confirm($token, 410);
    }

    public function testResetRevokesRememberedBrowserAndMobileSessions(): void
    {
        $credentials = ['username' => $this->user->getUsername(), 'password' => self::PASSWORD];
        $this->client->jsonRequest('POST', '/mobile/api/login', $credentials);
        self::assertResponseIsSuccessful();
        $mobile = json_decode($this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);
        $this->client->jsonRequest('POST', '/api/login', $credentials + ['remember' => true]);
        self::assertResponseIsSuccessful();
        $this->confirm($this->token(), 204);
        $this->client->request('GET', '/api/auth/me');
        self::assertResponseStatusCodeSame(401);
        $this->client->request('GET', '/mobile/api/auth/me', server: ['HTTP_AUTHORIZATION' => 'Bearer '.$mobile['access_token']]);
        self::assertResponseStatusCodeSame(401);
        $this->client->jsonRequest('POST', '/mobile/api/refresh', ['refresh_token' => $mobile['refresh_token']]);
        self::assertResponseStatusCodeSame(401);
        foreach (['browser_device', 'mobile_device'] as $table) {
            self::assertSame(0, (int) $this->em->getConnection()->fetchOne("SELECT COUNT(*) FROM $table WHERE user_id = ?", [$this->user->getId()]));
        }
    }
}
