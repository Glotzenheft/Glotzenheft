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
use App\Enum\AccountStatus;
use App\Enum\UserRole;
use App\Enum\SecurityEventType;
use App\Repository\SecurityEventRepository;
use Doctrine\ORM\EntityManagerInterface;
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

    private function login(): void
    {
        $this->client->jsonRequest('POST', '/api/login', [
            'username' => $this->user->getUsername(), 'password' => self::PASSWORD,
        ]);
        self::assertResponseIsSuccessful();
    }

    private function requestAccount(): void
    {
        $this->client->request('GET', '/api/auth/me');
    }

    private function requestCode(string $email): string
    {
        $this->client->jsonRequest('POST', '/api/auth/email/request', ['email' => $email, 'password' => self::PASSWORD]);
        self::assertResponseStatusCodeSame(204);
        return $this->latestCode($email);
    }

    private function latestCode(string $email): string
    {
        $messages = self::getMailerMessages();
        $message = end($messages);
        self::assertInstanceOf(\Symfony\Component\Mime\Email::class, $message);
        self::assertSame(strtolower($email), $message->getTo()[0]->getAddress());
        self::assertSame(1, preg_match('/[0-9]{6}/', (string) $message->getTextBody(), $matches));
        return $matches[0];
    }

    private function emailState(): array
    {
        $this->client->request('GET', '/api/auth/email');
        return json_decode($this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);
    }

    private function linked(): string
    {
        $this->login();
        $email = uniqid('confirmed').'@example.test';
        $this->em->getConnection()->insert('account_email', [
            'user_id' => $this->user->getId(), 'address' => $email, 'verified_at' => time(), 'failures' => 0,
        ]);
        return $email;
    }

    public function testChangeKeepsOldAddressUntilConfirmedAndNotifiesIt(): void
    {
        $old = $this->linked();
        $new = uniqid('new').'@example.test';
        $code = $this->requestCode($new);
        self::assertSame($old, $this->emailState()['address']);
        $this->client->jsonRequest('POST', '/api/auth/email/cancel', []);
        self::assertResponseStatusCodeSame(204);
        $this->client->jsonRequest('POST', '/api/auth/email/verify', ['purpose' => 'change', 'code' => $code]);
        self::assertResponseStatusCodeSame(410);
        $code = $this->requestCode($new);
        $this->client->jsonRequest('POST', '/api/auth/email/verify', ['purpose' => 'change', 'code' => $code]);
        self::assertResponseStatusCodeSame(204);
        self::assertSame($new, $this->emailState()['address']);
        $messages = self::getMailerMessages();
        self::assertSame($old, end($messages)->getTo()[0]->getAddress());
        self::assertSame('email_changed', self::getContainer()->get(SecurityEventRepository::class)->recent($this->user)[0]['type']);
    }

    public function testStrongerPolicyCannotBeBypassedByChangingAddressOrDowngrading(): void
    {
        $old = $this->linked();
        $auth = ['current' => $old, 'password' => self::PASSWORD];
        $this->client->jsonRequest('POST', '/api/auth/email/manage', $auth + ['action' => 'protect']);
        self::assertResponseStatusCodeSame(204);
        $new = uniqid('new').'@example.test';
        $this->client->jsonRequest('POST', '/api/auth/email/request', ['email' => $new, 'password' => self::PASSWORD]);
        $code = $this->latestCode($old);
        $this->client->jsonRequest('POST', '/api/auth/email/verify', ['purpose' => 'change', 'code' => $code]);
        self::assertResponseStatusCodeSame(409);
        $this->client->jsonRequest('POST', '/api/auth/email/verify', ['purpose' => 'authorize_change', 'code' => $code]);
        self::assertResponseStatusCodeSame(204);
        $this->latestCode($new);
        self::assertSame($old, $this->emailState()['address']);
        $this->client->jsonRequest('POST', '/api/auth/email/manage', $auth + ['action' => 'relax']);
        self::assertResponseStatusCodeSame(202);
        self::assertTrue($this->emailState()['protected']);
        $this->client->jsonRequest('POST', '/api/auth/email/manage', $auth + ['action' => 'remove']);
        self::assertResponseStatusCodeSame(202);
        $code = $this->latestCode($old);
        self::assertSame($old, $this->emailState()['address']);
        $this->client->jsonRequest('POST', '/api/auth/email/verify', ['purpose' => 'remove', 'code' => $code]);
        self::assertResponseStatusCodeSame(204);
        self::assertNull($this->emailState()['address']);
        $this->requestAccount();
        self::assertResponseIsSuccessful();
    }

    public function testProtectionFollowsTheNewAddressUntilConfirmedDowngrade(): void
    {
        $old = $this->linked();
        $new = uniqid('new').'@example.test';
        $this->client->jsonRequest('POST', '/api/auth/email/manage', [
            'current' => $old, 'password' => self::PASSWORD, 'action' => 'protect',
        ]);
        self::assertResponseStatusCodeSame(204);
        $this->client->jsonRequest('POST', '/api/auth/email/request', ['email' => $new, 'password' => self::PASSWORD]);
        foreach (['authorize_change' => $old, 'change' => $new] as $purpose => $recipient) {
            $this->client->jsonRequest('POST', '/api/auth/email/verify', [
                'purpose' => $purpose, 'code' => $this->latestCode($recipient),
            ]);
            self::assertResponseStatusCodeSame(204);
        }
        self::assertSame($new, $this->emailState()['address']);
        self::assertTrue($this->emailState()['protected']);
        $this->client->jsonRequest('POST', '/api/auth/email/manage', [
            'current' => $new, 'password' => self::PASSWORD, 'action' => 'relax',
        ]);
        self::assertResponseStatusCodeSame(202);
        $this->client->jsonRequest('POST', '/api/auth/email/verify', [
            'purpose' => 'relax', 'code' => $this->latestCode($new),
        ]);
        self::assertResponseStatusCodeSame(204);
        self::assertFalse($this->emailState()['protected']);
        self::assertSame($new, $this->emailState()['address']);
    }

    public function testPasswordRemovalAndInvalidMethod(): void
    {
        $old = $this->linked();
        foreach ([['remove', 'incorrect', 403], ['passkey', self::PASSWORD, 422], ['remove', self::PASSWORD, 204]] as [$action, $password, $status]) {
            $this->client->jsonRequest('POST', '/api/auth/email/manage', compact('action', 'password') + ['current' => $old]);
            self::assertResponseStatusCodeSame($status);
        }
        self::assertNull($this->emailState()['address']);
    }

    public function testEmailNeedsPasswordAndSingleUseCode(): void
    {
        $this->login();
        $email = uniqid('Test').'@example.test';
        $this->client->jsonRequest('POST', '/api/auth/email/request', ['email' => $email, 'password' => 'wrong']);
        self::assertResponseStatusCodeSame(403);
        $first = $this->requestCode($email);
        $this->client->jsonRequest('POST', '/api/auth/email/resend', []);
        self::assertResponseStatusCodeSame(429);
        $this->em->getConnection()->update('account_email', ['expires_at' => time() + 530], ['user_id' => $this->user->getId()]);
        $this->client->jsonRequest('POST', '/api/auth/email/resend', []);
        self::assertResponseStatusCodeSame(204);
        $code = $this->latestCode($email);
        self::assertNotSame($first, $code);
        foreach ([[$first, 422], [$code, 204], [$code, 410]] as [$input, $status]) {
            $this->client->jsonRequest('POST', '/api/auth/email/verify', ['code' => $input]);
            self::assertResponseStatusCodeSame($status);
        }
        $this->client->request('GET', '/api/auth/email');
        self::assertSame(['address' => strtolower($email), 'pending' => null, 'purpose' => null, 'protected' => false, 'retryAfter' => 0],
            json_decode($this->client->getResponse()->getContent(), true));
    }

    public function testAnotherAccountCanClaimTheAddressBeforeConfirmation(): void
    {
        $this->login();
        $email = uniqid('test').'@example.test';
        $code = $this->requestCode($email);
        $other = (new User())->setUsername(uniqid('other_'))->setPassword($this->user->getPassword())
            ->setTermsAccepted(true)->setTermsAcceptedAt(new \DateTimeImmutable());
        $this->em->persist($other);
        $this->em->flush();
        $this->em->getConnection()->insert('account_email', [
            'user_id' => $other->getId(), 'address' => $email, 'verified_at' => time(), 'failures' => 0,
        ]);
        $this->client->jsonRequest('POST', '/api/auth/email/verify', ['code' => $code]);
        self::assertResponseStatusCodeSame(410);
        $before = count(self::getMailerMessages());
        for ($i = 0; $i < 2; ++$i) {
            $this->em->getConnection()->update('account_email', ['expires_at' => time() + 530], ['user_id' => $this->user->getId()]);
            $this->client->jsonRequest('POST', '/api/auth/email/request', [
                'email' => strtoupper($email), 'password' => self::PASSWORD,
            ]);
            self::assertResponseStatusCodeSame(204);
            self::assertSame('', $this->client->getResponse()->getContent());
            self::assertEmailCount($before);
            $this->client->request('GET', '/api/auth/email');
            $state = json_decode($this->client->getResponse()->getContent(), true);
            self::assertSame($email, $state['pending']);
            self::assertNull($state['address']);
            self::assertSame('add', $state['purpose']);
        }
        foreach ([422, 422, 422, 422, 410] as $status) {
            $this->client->jsonRequest('POST', '/api/auth/email/verify', ['code' => $code]);
            self::assertResponseStatusCodeSame($status);
        }
        $this->client->request('GET', '/api/auth/email');
        self::assertSame(['address' => null, 'pending' => null, 'purpose' => null, 'protected' => false, 'retryAfter' => 0],
            json_decode($this->client->getResponse()->getContent(), true));
    }

    public function testEmailExpiresAndLocksAfterFiveFailures(): void
    {
        $this->login();
        $email = uniqid('test').'@example.test';
        $code = $this->requestCode($email);
        $wrong = $code === '000000' ? '000001' : '000000';
        foreach ([422, 422, 422, 422, 410, 410] as $i => $status) {
            $this->client->jsonRequest('POST', '/api/auth/email/verify', ['code' => $i === 5 ? $code : $wrong]);
            self::assertResponseStatusCodeSame($status);
        }
        $code = $this->requestCode($email);
        $this->em->getConnection()->update('account_email', ['expires_at' => time() - 1], ['user_id' => $this->user->getId()]);
        $this->client->jsonRequest('POST', '/api/auth/email/verify', ['code' => $code]);
        self::assertResponseStatusCodeSame(410);
    }

    public function testLocalMailIsImmediateAndUsesOnlyTheFixedInbox(): void
    {
        $this->login();
        $this->client->jsonRequest('POST', '/api/dev/mail-test', ['to' => 'ignored@example.test']);
        self::assertResponseStatusCodeSame(204);
        self::assertEmailCount(1);
        $message = self::getMailerMessage();
        self::assertInstanceOf(\Symfony\Component\Mime\Email::class, $message);
        self::assertSame(['test@glotzenheft.test'], array_map(static fn ($address) => $address->getAddress(), $message->getTo()));
        self::assertEmailTextBodyContains($message, 'Mailpit');
        self::assertEmailTextBodyNotContains($message, $this->user->getUsername());
    }

    public function testHistoryShowsOnlyOwnEventsAndNeverExposesCredentials(): void
    {
        $other = (new User())->setUsername(uniqid('other_'))->setPassword($this->user->getPassword())
            ->setTermsAccepted(true)->setTermsAcceptedAt(new \DateTimeImmutable());
        $this->em->persist($other);
        $this->em->flush();
        $other->grantRole(UserRole::ADMIN);
        $this->em->flush();
        $this->client->jsonRequest('POST', '/api/login', [
            'username' => $this->user->getUsername(), 'password' => 'wrong password',
        ]);
        self::assertResponseStatusCodeSame(401);
        $this->login();
        $this->client->request('GET', '/api/auth/security-events?userId='.$other->getId());
        self::assertResponseIsSuccessful();
        $events = json_decode($this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);
        self::assertSame(['browser_login', 'login_failed'], array_column($events, 'type'));
        foreach ($events as $event) {
            self::assertSame(['type', 'occurredAt'], array_keys($event));
            self::assertIsInt($event['occurredAt']);
        }
    }

    public function testHistoryTracksAccountChangesAndIsBounded(): void
    {
        $repo = self::getContainer()->get(SecurityEventRepository::class);
        $this->user->grantRole(UserRole::ADMIN);
        $this->em->flush();
        $this->user->setAccountStatus(AccountStatus::SUSPENDED);
        $this->em->flush();
        $this->user->setPassword('changed');
        $this->em->flush();
        self::assertSame(['password_changed', 'status_changed', 'roles_changed'],
            array_column($repo->recent($this->user), 'type'));
        $id = (int) $this->user->getId();
        for ($i = 0; $i < 51; ++$i) {
            $repo->record($id, SecurityEventType::LOGIN_FAILED);
        }
        $db = $this->em->getConnection();
        $count = 'SELECT COUNT(*) FROM security_event WHERE user_id = ?';
        self::assertSame(50, (int) $db->fetchOne($count, [$id]));
        $this->em->remove($this->user);
        $this->em->flush();
        self::assertSame(0, (int) $db->fetchOne($count, [$id]));
    }

    public function testOnlyOwnDevicesCanBeListedOrRevoked(): void
    {
        $other = (new User())->setUsername(uniqid('other_'))->setPassword($this->user->getPassword())
            ->setTermsAccepted(true)->setTermsAcceptedAt(new \DateTimeImmutable());
        $this->em->persist($other);
        $this->em->flush();
        $this->login();
        $this->client->request('GET', '/api/auth/sessions');
        $own = json_decode($this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);
        $jar = $this->client->getCookieJar();
        $original = $jar->get('MOCKSESSID', '/api');
        $jar->expire('MOCKSESSID', '/api');
        $this->client->jsonRequest('POST', '/api/login', [
            'username' => $other->getUsername(), 'password' => self::PASSWORD,
        ]);
        self::assertResponseIsSuccessful();
        $this->client->request('GET', '/api/auth/sessions');
        $sessions = json_decode($this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);
        self::assertCount(1, $sessions);
        self::assertNotSame($own[0]['id'], $sessions[0]['id']);
        $this->client->request('DELETE', '/api/auth/sessions/'.$own[0]['id']);
        self::assertResponseStatusCodeSame(404);
        $this->client->request('DELETE', '/api/auth/sessions');
        self::assertResponseStatusCodeSame(204);
        $jar->set($original);
        $this->requestAccount();
        self::assertResponseIsSuccessful();
    }

    public function testStatusChangesRevokePersistentCredentials(): void
    {
        $this->client->jsonRequest('POST', '/api/login', [
            'username' => $this->user->getUsername(), 'password' => self::PASSWORD, 'remember' => true,
        ]);
        self::assertResponseIsSuccessful();
        $this->managedUser()->setAccountStatus(AccountStatus::SUSPENDED);
        $this->em->flush();
        $this->client->getCookieJar()->expire('MOCKSESSID', '/api');
        $this->requestAccount();
        self::assertResponseStatusCodeSame(401);
        $this->managedUser()->setAccountStatus(AccountStatus::ACTIVE);
        $this->em->flush();
        $this->requestAccount();
        self::assertResponseStatusCodeSame(401);
    }

    public function testRoleChangesArePersistedAndVisibleOnlyAfterReauthentication(): void
    {
        $this->login();
        $this->managedUser()->grantRole(UserRole::ADMIN);
        $this->em->flush();
        $this->em->clear();
        $this->requestAccount();
        self::assertResponseStatusCodeSame(401);

        $this->login();
        $this->requestAccount();
        self::assertResponseIsSuccessful();
        self::assertTrue($this->client->getResponse()->headers->hasCacheControlDirective('no-store'));
        self::assertSame([
            'id' => $this->user->getId(), 'username' => $this->user->getUsername(), 'roles' => ['ROLE_USER', 'ROLE_ADMIN'], 'status' => 'active',
        ], json_decode($this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR));

        $this->managedUser()->revokeRole(UserRole::ADMIN);
        $this->em->flush();
        $this->requestAccount();
        self::assertResponseStatusCodeSame(401);
    }

    public function testInactiveAccountsCannotLoginOrReuseSessions(): void
    {
        foreach ([AccountStatus::SUSPENDED, AccountStatus::DEACTIVATED, AccountStatus::PENDING_VERIFICATION] as $status) {
            $this->login();
            $this->managedUser()->setAccountStatus($status);
            $this->em->flush();
            $this->client->jsonRequest('POST', '/api/login', [
                'username' => $this->user->getUsername(), 'password' => 'invalid-password',
            ]);
            self::assertResponseStatusCodeSame(401);
            self::assertJsonStringEqualsJsonString('{"error":"Invalid credentials"}', $this->client->getResponse()->getContent());
            $this->client->jsonRequest('POST', '/api/login', [
                'username' => $this->user->getUsername(), 'password' => self::PASSWORD,
            ]);
            if ($status === AccountStatus::SUSPENDED) {
                self::assertResponseStatusCodeSame(403);
                self::assertJsonStringEqualsJsonString('{"error":"account_suspended","until":null,"message":null}', $this->client->getResponse()->getContent());
            } elseif ($status === AccountStatus::DEACTIVATED) {
                self::assertResponseStatusCodeSame(403);
                self::assertJsonStringEqualsJsonString('{"error":"account_deactivated","until":null,"message":null}', $this->client->getResponse()->getContent());
            } else {
                self::assertResponseStatusCodeSame(401);
                self::assertJsonStringEqualsJsonString('{"error":"Invalid credentials"}', $this->client->getResponse()->getContent());
            }

            $this->requestAccount();
            self::assertResponseStatusCodeSame(401);
            $this->managedUser()->setAccountStatus(AccountStatus::ACTIVE);
            $this->em->flush();
            $this->requestAccount();
            self::assertResponseStatusCodeSame(401);
        }
    }
}
