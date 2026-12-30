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
use App\Repository\SecurityEventRepository;
use App\Tests\Integration\BrowserSessionFixture;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

final class MobileSessionTest extends WebTestCase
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

    /** @return array{access_token: string, refresh_token: string} */
    private function login(): array
    {
        $this->client->jsonRequest('POST', '/mobile/api/login', [
            'username' => $this->user->getUsername(), 'password' => self::PASSWORD,
        ]);
        self::assertResponseStatusCodeSame(200);
        self::assertFalse($this->client->getResponse()->headers->has('Set-Cookie'));
        self::assertTrue($this->client->getResponse()->headers->hasCacheControlDirective('no-store'));

        return json_decode($this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);
    }

    /** @return array<string, mixed> */
    private function refresh(string $token, int $status = 200): array
    {
        $this->client->jsonRequest('POST', '/mobile/api/refresh', ['refresh_token' => $token]);
        self::assertResponseStatusCodeSame($status);

        return json_decode($this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);
    }

    private function check(string $token, int $status = 200, string $path = '/mobile/api/auth/me'): void
    {
        $this->client->request('GET', $path, server: ['HTTP_AUTHORIZATION' => 'Bearer '.$token]);
        self::assertResponseStatusCodeSame($status);
    }

    public function testRotationAndReplayAreScopedToOneDevice(): void
    {
        $first = $this->login();
        $other = $this->login();
        $this->check($first['access_token']);
        $this->check($first['refresh_token'], 401);
        $db = $this->em->getConnection();
        self::assertSame(1, (int) $db->fetchOne('SELECT COUNT(*) FROM mobile_device WHERE access_hash = ?', [hash('sha256', $first['access_token'])]));
        self::assertSame(1, (int) $db->fetchOne('SELECT COUNT(*) FROM mobile_refresh_token WHERE token_hash = ?', [hash('sha256', $first['refresh_token'])]));
        $next = $this->refresh($first['refresh_token']);
        self::assertNotSame($first['refresh_token'], $next['refresh_token']);
        $this->check($first['access_token'], 401);
        $this->check($next['access_token']);
        $this->refresh($first['refresh_token'], 401);
        $this->check($next['access_token'], 401);
        $this->refresh($next['refresh_token'], 401);
        $this->check($other['access_token']);
        $this->client->request('POST', '/mobile/api/logout', server: ['HTTP_AUTHORIZATION' => 'Bearer '.$other['access_token']]);
        self::assertResponseStatusCodeSame(204);
        $this->refresh($other['refresh_token'], 401);
        $events = self::getContainer()->get(SecurityEventRepository::class)->recent($this->user);
        self::assertSame(['mobile_logout', 'refresh_reused', 'mobile_login', 'mobile_login'], array_column($events, 'type'));
    }

    public function testLimitsAndAccountRevocation(): void
    {
        $first = $this->login();
        $db = $this->em->getConnection();
        $db->update('mobile_device', ['access_expires_at' => time(), 'expires_at' => time() + 90], ['user_id' => $this->user->getId()]);
        $this->check($first['access_token'], 401);
        $next = $this->refresh($first['refresh_token']);
        self::assertLessThanOrEqual(90, $next['expires_in']);
        $this->managedUser()->revokeSessions();
        $this->em->flush();
        $this->check($next['access_token'], 401);
        $this->refresh($next['refresh_token'], 401);
        $last = $this->login();
        $db->update('mobile_device', ['expires_at' => time()], ['user_id' => $this->user->getId()]);
        $this->check($last['access_token'], 401);
        $this->refresh($last['refresh_token'], 401);
    }

    public function testMobileWritesAndSuspension(): void
    {
        $tokens = $this->login();
        $this->client->jsonRequest('PUT', '/mobile/api/user/settings/sfw', ['sfwMode' => true],
            ['HTTP_AUTHORIZATION' => 'Bearer '.$tokens['access_token']]);
        self::assertResponseIsSuccessful();
        self::assertTrue($this->managedUser()->isSfwMode());
        $this->managedUser()->setAccountStatus(AccountStatus::SUSPENDED);
        $this->em->flush();
        $this->check($tokens['access_token'], 401);
        $this->refresh($tokens['refresh_token'], 401);
        $this->client->jsonRequest('POST', '/mobile/api/login', [
            'username' => $this->user->getUsername(), 'password' => self::PASSWORD,
        ]);
        self::assertResponseStatusCodeSame(403);
        self::assertStringContainsString('account_suspended', $this->client->getResponse()->getContent());
        $this->managedUser()->setAccountStatus(AccountStatus::DEACTIVATED);
        $this->em->flush();
        $this->client->jsonRequest('POST', '/mobile/api/login', [
            'username' => $this->user->getUsername(), 'password' => self::PASSWORD,
        ]);
        self::assertResponseStatusCodeSame(403);
        self::assertJsonStringEqualsJsonString('{"error":"account_deactivated","until":null,"message":null}', $this->client->getResponse()->getContent());
    }

    public function testOtherAccountCannotListOrRevokeMobileDevice(): void
    {
        $other = (new User())->setUsername(uniqid('other_'))->setPassword($this->user->getPassword())
            ->setTermsAccepted(true)->setTermsAcceptedAt(new \DateTimeImmutable());
        $this->em->persist($other);
        $this->em->flush();
        $tokens = $this->login();
        $id = $this->em->getConnection()->fetchOne('SELECT id FROM mobile_device WHERE user_id = ?', [$this->user->getId()]);
        BrowserSessionFixture::prepare($this->client)->jsonRequest('POST', '/api/login', [
            'username' => $other->getUsername(), 'password' => self::PASSWORD,
        ]);
        self::assertResponseIsSuccessful();
        $this->client->request('GET', '/api/auth/sessions');
        self::assertCount(1, json_decode($this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR));
        $this->client->request('DELETE', '/api/auth/sessions/m_'.$id);
        self::assertResponseStatusCodeSame(404);
        $this->client->request('DELETE', '/api/auth/sessions');
        self::assertResponseStatusCodeSame(204);
        $this->check($tokens['access_token']);
    }

    public function testFeatureChangesDuringMobileSession(): void
    {
        $token = $this->login()['access_token'];
        $path = '/mobile/api/statistic/user-ratings';
        $this->check($token, 200, $path);
        $db = $this->em->getConnection();
        $db->insert('access_plan', ['name' => uniqid('Mobile_'), 'archived' => 0, 'settings' => '{"features":[],"badge":"none"}']);
        $db->insert('account_access', ['user_id' => $this->user->getId(), 'plan_id' => $db->lastInsertId(),
            'starts_at' => time()-60, 'expires_at' => time()+60, 'settings' => '{}']);
        $this->check($token, 403, $path);
        $this->check($token, 403, '/mobile/api/tracklists');
        $db->update('account_access', ['expires_at' => time()-1], ['user_id' => $this->user->getId()]);
        $this->check($token, 200, $path);
        $this->check($token, 200, '/mobile/api/tracklists');
        $this->em->getConnection()->update('feature_rule', ['settings' => '{"state":"disabled"}'],
            ['feature_key' => 'statistics.user_ratings']);
        $this->check($token, 403, $path);
    }

    public function testIndependentFirewallsAndSharedDeviceList(): void
    {
        $first = $this->login();
        $other = $this->login();
        $this->check($first['access_token'], 401, '/api/auth/me');
        $this->check($first['access_token'], 200, '/mobile/api/tracklists');
        BrowserSessionFixture::prepare($this->client)->jsonRequest('POST', '/api/login', [
            'username' => $this->user->getUsername(), 'password' => self::PASSWORD,
        ]);
        self::assertResponseIsSuccessful();
        $this->client->request('GET', '/mobile/api/auth/me');
        self::assertResponseStatusCodeSame(401);
        $this->client->request('GET', '/api/auth/sessions');
        self::assertResponseIsSuccessful();
        $list = json_decode($this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);
        self::assertCount(3, $list);
        $id = 'm_'.$this->em->getConnection()->fetchOne('SELECT id FROM mobile_device WHERE access_hash = ?', [hash('sha256', $first['access_token'])]);
        self::assertContains($id, array_column($list, 'id'));
        $this->client->request('DELETE', '/api/auth/sessions/'.$id);
        self::assertResponseStatusCodeSame(204);
        $this->check($first['access_token'], 401);
        $this->check($other['access_token']);
        $this->client->request('DELETE', '/api/auth/sessions');
        self::assertResponseStatusCodeSame(204);
        $this->check($other['access_token'], 401);
        $this->refresh($other['refresh_token'], 401);
    }
}
