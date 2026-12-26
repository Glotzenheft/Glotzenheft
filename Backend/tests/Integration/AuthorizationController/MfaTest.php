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
use OTPHP\TOTP;
use Symfony\Component\Clock\Clock;
use App\Repository\SecurityEventRepository;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

final class MfaTest extends WebTestCase
{
    private KernelBrowser $client;
    private EntityManagerInterface $em;
    private User $user;
    private string $email;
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

    private function post(string $path, array $body, int $status = 200): array
    {
        $this->client->jsonRequest('POST', $path, $body);
        self::assertResponseStatusCodeSame($status);
        return json_decode($this->client->getResponse()->getContent(), true) ?? [];
    }

    private function credentials(): array
    {
        return ['username' => $this->user->getUsername(), 'password' => self::PASSWORD];
    }

    private function manage(string $action, string $code = '', int $status = 200): array
    {
        return $this->post('/api/auth/mfa/manage', compact('action', 'code') + ['password' => self::PASSWORD], $status);
    }

    private function enroll(): array
    {
        $this->post('/api/login', $this->credentials());
        $setup = $this->manage('enable');
        self::assertStringStartsWith('data:image/png;base64,', $setup['qr']);
        $this->client->request('GET', '/api/auth/mfa');
        self::assertJsonStringEqualsJsonString('{"enabled":false,"remaining":0}', $this->client->getResponse()->getContent());
        $otp = TOTP::createFromSecret($setup['secret'], Clock::get());
        $proof = ['challenge' => $setup['challenge'], 'code' => $otp->now()];
        $this->post('/api/auth/mfa/confirm', ['code' => 'invalid'] + $proof, 422);
        $codes = $this->post('/api/auth/mfa/confirm', $proof)['codes'];
        self::assertCount(10, array_unique($codes));
        $this->post('/api/auth/mfa/confirm', $proof, 410);
        $this->client->request('GET', '/api/auth/mfa');
        self::assertJsonStringEqualsJsonString('{"enabled":true,"remaining":10}', $this->client->getResponse()->getContent());
        $row = $this->em->getConnection()->fetchAssociative('SELECT * FROM account_mfa WHERE user_id = ?', [$this->user->getId()]);
        self::assertStringNotContainsString($setup['secret'], $row['ciphertext']);
        self::assertStringNotContainsString(str_replace('-', '', $codes[0]), $row['recovery']);
        self::assertEmailCount(1);
        return [$otp, $codes, $proof['code']];
    }

    public function testPasswordAloneCreatesNoSessionAndCodesAreSingleUse(): void
    {
        [$otp, $codes, $used] = $this->enroll();
        $this->post('/api/logout', [], 204);
        $start = $this->post('/api/login', $this->credentials() + ['remember' => true], 202);
        self::assertSame(['challenge'], array_keys($start));
        self::assertNull($this->client->getCookieJar()->get('GLOTZENREMEMBER', '/api'));
        $this->client->request('GET', '/api/auth/me');
        self::assertResponseStatusCodeSame(401);
        $this->post('/api/login/mfa', $start + ['code' => $used], 401);
        $this->post('/mobile/api/login/mfa', $start + ['code' => $codes[0]], 401);
        $this->post('/api/login/mfa', $start + ['code' => $codes[0]]);
        self::assertNotNull($this->client->getCookieJar()->get('GLOTZENREMEMBER', '/api'));
        $this->client->request('GET', '/api/auth/me');
        self::assertResponseIsSuccessful();
        $this->post('/api/logout', [], 204);
        $this->post('/api/login/mfa', $start + ['code' => $codes[1]], 401);
        $next = $this->post('/mobile/api/login', $this->credentials(), 202);
        $this->post('/mobile/api/login/mfa', $next + ['code' => $codes[0]], 401);
        $pair = $this->post('/mobile/api/login/mfa', $next + ['code' => $otp->at(time() + 30)]);
        self::assertArrayHasKey('access_token', $pair);
        self::assertArrayHasKey('refresh_token', $pair);
    }

    public function testRenewReplaceAndDisableRequireFreshProof(): void
    {
        [, $codes] = $this->enroll();
        $this->manage('disable', '', 403);
        $this->post('/api/auth/mfa/manage', ['password' => 'wrong', 'action' => 'disable', 'code' => $codes[0]], 403);
        $new = $this->manage('renew', $codes[0])['codes'];
        $this->manage('replace', $codes[1], 403);
        $setup = $this->manage('replace', $new[0]);
        $this->client->request('GET', '/api/auth/mfa');
        self::assertJsonStringEqualsJsonString('{"enabled":true,"remaining":9}', $this->client->getResponse()->getContent());
        $replacement = $this->post('/api/auth/mfa/confirm', [
            'challenge' => $setup['challenge'], 'code' => TOTP::createFromSecret($setup['secret'], Clock::get())->now(),
        ])['codes'];
        $this->manage('disable', $new[1], 403);
        $this->manage('disable', $replacement[0]);
        $this->post('/api/logout', [], 204);
        $this->post('/api/login', $this->credentials());
        $events = self::getContainer()->get(SecurityEventRepository::class)->recent($this->user);
        foreach (['mfa_enabled', 'recovery_used', 'recovery_renewed', 'mfa_replaced', 'mfa_disabled'] as $type) {
            self::assertContains($type, array_column($events, 'type'));
        }
        self::assertEmailCount(4);
    }

    public function testPasswordResetKeepsFactorAndInvalidatesOldChallenge(): void
    {
        [, $codes] = $this->enroll();
        $this->post('/api/logout', [], 204);
        $before = $this->post('/api/login', $this->credentials(), 202);
        $this->post('/api/password-reset/request', ['email' => $this->email], 202);
        $messages = self::getMailerMessages();
        self::assertSame(1, preg_match('~/auth/recover#([a-f0-9]{64})~', end($messages)->getTextBody(), $match));
        $password = 'Another strong password for testing';
        $this->post('/api/password-reset/confirm', ['token' => $match[1], 'new_password' => $password], 204);
        $this->post('/api/login/mfa', $before + ['code' => $codes[0]], 401);
        $after = $this->post('/api/login', ['password' => $password] + $this->credentials(), 202);
        $this->post('/api/login/mfa', $after + ['code' => $codes[0]]);
    }

    public function testSecondFactorLimitSurvivesRestartingLogin(): void
    {
        [, $codes] = $this->enroll();
        $this->post('/api/logout', [], 204);
        $start = $this->post('/api/login', $this->credentials(), 202);
        for ($i = 0; $i < 5; ++$i) {
            $this->post('/api/login/mfa', $start + ['code' => 'invalid'], 401);
        }
        $next = $this->post('/api/login', $this->credentials(), 202);
        $this->post('/api/login/mfa', $next + ['code' => $codes[0]], 429);
    }
}
