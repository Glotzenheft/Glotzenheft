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

    /**
     * @param array<string,mixed> $body
     * @return array<string,mixed>
     */
    private function post(string $path, array $body, int $status = 200): array
    {
        $this->client->jsonRequest('POST', $path, $body);
        self::assertResponseStatusCodeSame($status);
        return json_decode($this->client->getResponse()->getContent(), true) ?? [];
    }

    /** @return array{username:string,password:string} */
    private function credentials(): array
    {
        return ['username' => $this->user->getUsername(), 'password' => self::PASSWORD];
    }

    /** @return array<string,mixed> */
    private function manage(string $action, string $code = '', int $status = 200): array
    {
        return $this->post('/api/auth/mfa/manage', compact('action', 'code') + ['password' => self::PASSWORD], $status);
    }

    /** @return array{TOTP,list<string>,string} */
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

    /** @return array{\Closure(string $origin=,int $flags=,bool $admin=,?array<string,mixed> $system=,?array<string,mixed> $options=): array{token:string,credential:string},string,list<string>} */
    private function passkey(bool $mfa = false, string $label = 'Laptop', int $existing = 0): array
    {
        $encode = static fn (string $raw) => sodium_bin2base64($raw, SODIUM_BASE64_VARIANT_URLSAFE_NO_PADDING);
        $key = openssl_pkey_new(['private_key_type' => OPENSSL_KEYTYPE_EC, 'curve_name' => 'prime256v1']);
        $ec = openssl_pkey_get_details($key)['ec'];
        $id = random_bytes(32);
        $rp = hash('sha256', 'localhost', true);
        $data = ['password' => self::PASSWORD, 'label' => $label];
        if ($mfa) {
            [, $codes] = $this->enroll();
            $this->post('/api/auth/passkeys/manage', $data, 403);
            $data['code'] = $codes[0];
        } else {
            $this->post('/api/login', $this->credentials());
        }
        $setup = $this->post('/api/auth/passkeys/manage', $data);
        self::assertCount($existing, $setup['options']['excludeCredentials']);
        self::assertSame('required', $setup['options']['authenticatorSelection']['residentKey']);
        $client = static fn ($type, $challenge, $origin = 'http://localhost:4200') =>
            json_encode(compact('type', 'challenge', 'origin') + ['crossOrigin' => false], JSON_THROW_ON_ERROR);

        // CTAP2 test authenticator: COSE EC2 public key and a "none" attestation.
        $cose = "\xa5\x01\x02\x03\x26\x20\x01\x21\x58\x20".str_pad($ec['x'], 32, "\0", STR_PAD_LEFT)
            ."\x22\x58\x20".str_pad($ec['y'], 32, "\0", STR_PAD_LEFT);
        $auth = $rp."\x45".pack('N', 0).str_repeat("\0", 16).pack('n', 32).$id.$cose;
        $attestation = "\xa3\x63fmt\x64none\x67attStmt\xa0\x68authData\x58".chr(strlen($auth)).$auth;
        $base = ['type' => 'public-key', 'id' => $encode($id), 'rawId' => $encode($id)];
        $proof = ['token' => $setup['token'], 'credential' => json_encode($base + ['response' => [
            'clientDataJSON' => $encode($client('webauthn.create', $setup['options']['challenge'])),
            'attestationObject' => $encode($attestation), 'transports' => ['internal'],
        ]], JSON_THROW_ON_ERROR)];
        $this->post('/api/auth/passkeys/confirm', $proof);
        $this->post('/api/auth/passkeys/confirm', $proof, 410);
        $this->client->request('GET', '/api/auth/passkeys');
        $list = json_decode($this->client->getResponse()->getContent(), true);
        self::assertCount($existing + 1, $list['keys']);
        self::assertContains(['id' => hash('sha256', $id), 'label' => $label], $list['keys']);
        $this->post('/api/logout', [], 204);

        $sign = function (string $origin = 'http://localhost:4200', int $flags = 5, bool $admin = false,
            ?array $system = null, ?array $options = null) use ($rp, $key, $client, $base, $encode, $setup) {
            $options ??= $system !== null ? $this->post('/api/admin/system/options', $system)
                : $this->post($admin ? '/api/admin/options' : '/api/login/passkey/options', []);
            self::assertSame('required', $options['options']['userVerification']);
            $json = $client('webauthn.get', $options['options']['challenge'], $origin);
            $auth = $rp.chr($flags).pack('N', 0);
            openssl_sign($auth.hash('sha256', $json, true), $signature, $key, OPENSSL_ALGO_SHA256);
            return ['token' => $options['token'], 'credential' => json_encode($base + ['response' => [
                'clientDataJSON' => $encode($json), 'authenticatorData' => $encode($auth),
                'signature' => $encode($signature), 'userHandle' => $setup['options']['user']['id'],
            ]], JSON_THROW_ON_ERROR)];
        };
        return [$sign, hash('sha256', $id), $codes ?? []];
    }

    private function adminLogin(string $recovery): void
    {
        $app = new \Symfony\Bundle\FrameworkBundle\Console\Application(self::$kernel);
        $command = new \Symfony\Component\Console\Tester\CommandTester($app->find('app:admin:promote'));
        self::assertSame(0, $command->execute(['username' => $this->user->getUserIdentifier()]), $command->getDisplay());
        $challenge = $this->post('/api/login', $this->credentials(), 202);
        $this->post('/api/login/mfa', $challenge + ['code' => $recovery]);
        $this->client->request('GET', '/api/admin/dashboard');
        self::assertResponseStatusCodeSame(403);
    }

    public function testAdminPasskeyHasItsOwnPurpose(): void
    {
        [$sign, , $codes] = $this->passkey(true);
        $this->adminLogin($codes[1]);
        $this->post('/api/admin/unlock', ['password' => self::PASSWORD, 'proof' => $sign()], 403);
        $proof = $sign(admin: true);
        $this->post('/api/admin/unlock', ['proof' => $proof]);
        $this->client->request('GET', '/api/admin/dashboard');
        self::assertResponseIsSuccessful();
        $this->client->request('GET', '/api/admin/features');
        $revision = json_decode($this->client->getResponse()->getContent(), true)['revision'];
        $group = ['action' => 'group', 'revision' => $revision, 'name' => 'Alpha', 'reason' => 'Test'];
        $confirm = fn () => $sign(options: $this->post('/api/admin/features/options', $group));
        $this->post('/api/admin/features', ['name' => 'Beta','proof' => $confirm()] + $group, 403);
        $signed = $group + ['proof' => $confirm()];
        $this->post('/api/admin/features', $signed);
        $this->post('/api/admin/features', $signed, 403);
        $policy = ['registration' => 'verified', 'reason' => 'Test'];
        $this->post('/api/admin/system', $policy + ['proof' => $sign(admin: true)], 403);
        $this->post('/api/admin/system', $policy + ['proof' => $sign(system: $policy), 'maintenance' => true], 403);
        $body = $policy + ['proof' => $sign(system: $policy)];
        $this->post('/api/admin/system', $body);
        $this->post('/api/admin/system', $body, 403);
        $this->post('/api/admin/unlock', ['password' => self::PASSWORD, 'proof' => $proof], 403);
    }

    public function testRenewalRequiresAnActiveGrantAndFreshProof(): void
    {
        [$sign, , $codes] = $this->passkey(true);
        $this->adminLogin($codes[1]);
        $path = '/api/admin/renew';
        $this->post($path.'/options', [], 403);
        $this->post($path, ['password' => self::PASSWORD], 403);
        $this->post('/api/admin/unlock', ['proof' => $sign(admin: true)]);
        $session = $this->client->getRequest()->getSession();
        $old = time() + 45;
        $session->set('admin_grant', ['until' => $old] + $session->get('admin_grant'));
        $session->save();
        $this->post($path, ['password' => 'wrong'], 403);
        $this->client->request('GET', '/api/admin/access');
        self::assertSame($old, json_decode($this->client->getResponse()->getContent(), true)['until']);

        $repo = self::getContainer()->get(\App\Repository\AdminRepository::class);
        $repo->save(['minutes' => 5] + $repo->policy());
        $now = time();
        $until = $this->post($path, ['password' => self::PASSWORD])['until'];
        self::assertGreaterThanOrEqual($now + 300, $until);
        self::assertLessThanOrEqual(time() + 300, $until);
        $this->client->request('GET', '/api/admin/access');
        self::assertSame($until, json_decode($this->client->getResponse()->getContent(), true)['until']);

        $this->post($path, ['proof' => $sign(admin: true)], 403);
        $proof = $sign(options: $this->post($path.'/options', []));
        $this->post($path, ['proof' => $proof]);
        $this->post($path, ['proof' => $proof], 403);
        $this->post('/api/admin/lock', []);
        $this->post($path, ['password' => self::PASSWORD], 403);
    }

    public function testPasskeyConfirmsOnlyTheSelectedAccountAndStatusChange(): void
    {
        [$sign, , $codes] = $this->passkey(true);
        $this->adminLogin($codes[1]);
        $this->post('/api/admin/unlock', ['proof' => $sign(admin: true)]);
        $paths = [];
        for ($i = 0; $i < 2; ++$i) {
            $target = (new User())->setUsername(uniqid('target_'))->setTermsAccepted(true)
                ->setTermsAcceptedAt(new \DateTimeImmutable())->setPassword($this->user->getPassword());
            $this->em->persist($target);
            $this->em->flush();
            $paths[] = '/api/admin/users/'.$target->getId().'/actions';
        }
        [$path, $other] = $paths;
        $suspend = ['action' => 'suspend', 'reason' => 'Intern', 'days' => 10, 'message' => 'Hinweis'];
        $disable = ['action' => 'deactivate', 'reason' => 'Stilllegung'];
        $confirm = fn (array $action) => $sign(options: $this->post($path.'/options', $action));
        $this->post($path, $suspend, 422);
        $this->post($path.'/options', ['action' => 'promote', 'reason' => 'Test'], 403);
        $this->post('/api/admin/users/'.$this->user->getId().'/actions/options', $suspend, 403);
        $this->post($other, $suspend + ['proof' => $confirm($suspend)], 403);
        $this->post($path, $suspend + ['proof' => $sign(admin: true)], 403);
        foreach (['days' => 0, 'action' => 'deactivate', 'reason' => 'Anders', 'message' => 'Anders'] as $key => $value) {
            $this->post($path, [$key => $value, 'proof' => $confirm($suspend)] + $suspend, 403);
        }
        $body = $suspend + ['proof' => $confirm($suspend)];
        $this->post($path, $body);
        $this->post($path, ['action' => 'activate', 'reason' => 'Test', 'password' => self::PASSWORD]);
        $this->post($path, $body, 403);
        $this->post($path, $disable + ['proof' => $confirm($disable)]);
        $this->client->request('GET', dirname($path));
        self::assertSame('deactivated', json_decode($this->client->getResponse()->getContent(), true)['user']['status']);
    }

    public function testPasskeyCanRestoreBothStatusesRepeatedlyWithFreshConfirmations(): void
    {
        [$sign, , $codes] = $this->passkey(true);
        $this->adminLogin($codes[1]);
        $this->post('/api/admin/unlock', ['proof' => $sign(admin: true)]);
        $target = (new User())->setUsername(uniqid('target_'))->setTermsAccepted(true)
            ->setTermsAcceptedAt(new \DateTimeImmutable())->setPassword($this->user->getPassword());
        $this->em->persist($target);
        $this->em->flush();
        $path = '/api/admin/users/'.$target->getId().'/actions';
        $restore = ['action' => 'activate', 'reason' => 'Prüfung'];
        $confirm = fn (array $action) => $action + ['proof' => $sign(options: $this->post($path.'/options', $action))];
        $this->post($path.'/options', $restore, 409);
        $previous = null;
        foreach (['deactivate', 'deactivate', 'suspend'] as $action) {
            $this->post($path, $confirm(['action' => $action, 'reason' => 'Prüfung']));
            if ($previous !== null) {
                $this->post($path, $previous, 403);
            }
            $previous = $confirm($restore);
            $this->post($path, $previous);
            $this->client->request('GET', dirname($path));
            self::assertSame('active', json_decode($this->client->getResponse()->getContent(), true)['user']['status']);
        }
    }

    public function testSuspensionNoticeRequiresProofAndDoesNotCreateSession(): void
    {
        [$sign] = $this->passkey();
        $user = $this->em->find(User::class, $this->user->getId());
        $until = time() + 864000;
        $user->setAccountStatus(\App\Enum\AccountStatus::SUSPENDED, $until, 'Öffentlicher Hinweis');
        $this->em->flush();
        $this->post('/api/login/passkey', $sign(flags: 1), 401);
        $notice = ['error' => 'account_suspended', 'until' => $until, 'message' => 'Öffentlicher Hinweis'];
        self::assertSame($notice, $this->post('/api/login/passkey', $sign(), 403));
        self::assertSame($notice, $this->post('/api/login', $this->credentials(), 403));
        $this->post('/api/login', ['password' => 'incorrect'] + $this->credentials(), 401);
        $stats = self::getContainer()->get(\App\Repository\AdminStatistics::class)->dashboard();
        $failures = array_values(array_filter($stats['failures'], fn (array $row) => (int) $row['userId'] === $user->getId()));
        self::assertSame(['password','suspended','suspended'], array_slice(array_column($failures, 'failure'), 0, 3));
        self::assertSame(['browser','browser','passkey'], array_slice(array_column($failures, 'channel'), 0, 3));
        $this->em->find(User::class, $user->getId())->setAccountStatus(\App\Enum\AccountStatus::DEACTIVATED);
        $this->em->flush();
        $this->post('/api/login/passkey', $sign(flags: 1), 401);
        self::assertSame(['error' => 'account_deactivated', 'until' => null, 'message' => null],
            $this->post('/api/login/passkey', $sign(), 403));
        $this->client->request('GET', '/api/auth/me');
        self::assertResponseStatusCodeSame(401);
    }

    public function testAdminRoleLifecycleAndTargetedRecovery(): void
    {
        [$otp, $codes] = $this->enroll();
        $this->post('/api/logout', [], 204);
        $this->adminLogin($codes[0]);
        $this->post('/api/admin/unlock', ['password' => self::PASSWORD, 'code' => $otp->at(time()+30)]);
        $target = (new User())->setUsername(uniqid('subject_'))->setTermsAccepted(true)
            ->setTermsAcceptedAt(new \DateTimeImmutable())->setPassword($this->user->getPassword());
        $this->em->persist($target);
        $this->em->flush();
        $id = $target->getId();
        $email = $target->getUsername().'@example.test';
        $this->em->getConnection()->insert('account_email', [
            'user_id' => $id, 'address' => $email, 'verified_at' => time(), 'failures' => 0,
        ]);
        $auth = self::getContainer()->get(\App\Service\Authorization\AuthenticatorCodes::class);
        $setup = $auth->provision($id, $target->getUserIdentifier());
        $auth->activate($id, $setup['ciphertext'], TOTP::createFromSecret($setup['secret'], Clock::get())->now());
        $body = ['password' => self::PASSWORD, 'reason' => 'Rollenwechsel'];
        $path = '/api/admin/users/'.$id.'/actions';
        $version = $target->getSessionVersion();
        $this->post($path, $body + ['action' => 'promote']);
        $target = $this->em->find(User::class, $id);
        self::assertContains('ROLE_ADMIN', $target->getRoles());
        self::assertGreaterThan($version, $target->getSessionVersion());
        $this->post($path, $body + ['action' => 'demote']);
        $target = $this->em->find(User::class, $id);
        self::assertNotContains('ROLE_ADMIN', $target->getRoles());
        $this->post($path, $body + ['action' => 'reset']);
        $messages = self::getMailerMessages();
        $message = end($messages);
        self::assertInstanceOf(\Symfony\Component\Mime\Email::class, $message);
        self::assertSame($email, $message->getTo()[0]->getAddress());
        self::assertStringContainsString('/auth/recover#', $message->getTextBody());
        $this->client->request('GET', '/api/admin/audit');
        self::assertResponseIsSuccessful();
        self::assertStringNotContainsString($email, $this->client->getResponse()->getContent());
        self::assertStringNotContainsString('/auth/recover#', $this->client->getResponse()->getContent());
    }

    public function testAdminGrantExpiresIndependently(): void
    {
        [$otp, $codes] = $this->enroll();
        $this->post('/api/logout', [], 204);
        $this->adminLogin($codes[0]);
        $this->post('/api/admin/unlock', ['password' => self::PASSWORD, 'code' => $otp->at(time()+30)]);
        $session = $this->client->getRequest()->getSession();
        $session->set('admin_grant', ['until' => time()-1] + $session->get('admin_grant'));
        $session->save();
        $this->post('/api/admin/renew', ['password' => self::PASSWORD], 403);
        $this->client->request('GET', '/api/admin/system');
        self::assertResponseStatusCodeSame(403);
        $this->client->request('GET', '/api/auth/me');
        self::assertResponseIsSuccessful();
    }

    public function testPolicyEnforcesInvitationsWithoutDisclosingAddressList(): void
    {
        $repo = self::getContainer()->get(\App\Repository\AdminRepository::class);
        $address = uniqid('mail_').'@example.test';
        $signup = ['username' => uniqid('konto_'), 'password' => self::PASSWORD, 'terms_accepted' => true];
        $repo->save(['registration' => 'closed']);
        $this->post('/api/register', $signup, 403);
        $repo->save(['registration' => 'verified']);
        $this->post('/api/register', $signup, 403);
        $repo->save(['registration' => 'invite', 'invited' => $address]);
        $challenge = $this->post('/api/register', $signup + ['email' => 'other_'.$address], 202);
        self::assertEmailCount(0);
        $this->post('/api/register/confirm', $challenge + ['code' => '123456'], 422);
        $allowed = $this->post('/api/register', $signup + ['email' => $address], 202);
        self::assertSame(array_keys($challenge), array_keys($allowed));
        self::assertEmailCount(1);
        $repo->save(['maintenance' => true]);
        $this->client->request('GET', '/api/search/movie', ['q' => '']);
        self::assertResponseStatusCodeSame(503);
        $this->client->request('GET', '/api/site');
        self::assertResponseIsSuccessful();
        $this->post('/api/login', $this->credentials());
        $this->client->request('GET', '/api/auth/me');
        self::assertResponseIsSuccessful();
        foreach (['/api/auth/email', '/api/auth/sessions', '/api/user/settings/sfw'] as $path) {
            $this->client->request('GET', $path);
            self::assertResponseStatusCodeSame(503);
        }
        $this->post('/api/password-reset/request', ['email' => $this->email], 503);
        $this->post('/api/logout', [], 204);
    }

    public function testDynamicPlansAndSelfGrants(): void
    {
        [$otp, $codes] = $this->enroll();
        $path = '/api/admin/features';
        $this->client->request('GET', $path);
        self::assertResponseStatusCodeSame(403);
        $this->post('/api/logout', [], 204);
        $this->adminLogin($codes[0]);
        $this->post('/api/admin/unlock', ['password' => self::PASSWORD, 'code' => $otp->at(time()+30)]);
        $target = $this->user->getId();
        $read = function () use ($path, $target) {
            $this->client->request('GET', $path, ['target' => $target]);
            self::assertResponseIsSuccessful();
            return json_decode($this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);
        };
        $write = function (array $fields, int $status = 200) use ($read, $path) {
            $this->post($path, $fields + ['password' => self::PASSWORD, 'reason' => 'Test',
                'revision' => $read()['revision']], $status);
        };
        $key = 'statistics.user_ratings';
        $before = $read();
        $definitions = array_column($before['features'], null, 'key');
        self::assertSame([], $definitions['activities.media']['requires']);
        self::assertSame(['episodes.manage'], $definitions['episodes.bulk']['requires']);
        $premium = array_column($before['plans'], 'id', 'name')['Premium'];
        $write(['action' => 'grant','id' => $premium,'target' => $target]);
        self::assertSame('Premium', $read()['account']['plan']['name']);
        self::assertNull($read()['account']['expiresAt']);
        $this->client->request('GET', '/api/auth/me');
        $profile = json_decode($this->client->getResponse()->getContent(), true);
        self::assertContains('ROLE_ADMIN', $profile['roles']);
        self::assertSame('gold', $profile['access']['plan']['badge']);
        self::assertArrayNotHasKey('exceptions', $profile['access']);
        $write(['action' => 'plan', 'name' => 'Basis', 'password' => 'wrong'], 403);
        $write(['action' => 'plan', 'name' => 'Basis', 'badge' => '#20c0fe', 'icon' => 'none']);
        $id = array_column($read()['plans'], 'id', 'name')['Basis'];
        $grant = compact('id', 'target') + ['action' => 'grant','duration' => 'month'];
        $write($grant + ['revision' => $before['revision']], 409);
        $write($grant);
        $this->client->request('GET', '/api/admin/users', ['plan' => $id, 'sort' => 'plan']);
        self::assertResponseIsSuccessful();
        self::assertSame('Basis', json_decode($this->client->getResponse()->getContent(), true)['items'][0]['plan']);
        self::assertSame('#20c0fe', $read()['account']['plan']['badge']);
        self::assertSame('none', $read()['account']['plan']['icon']);
        $expiry = $read()['account']['expiresAt'];
        self::assertGreaterThan(time(), $expiry);
        $write($grant + ['extend' => true]);
        self::assertGreaterThan($expiry, $read()['account']['expiresAt']);
        $this->client->request('GET', '/api/statistic/user-ratings');
        self::assertResponseStatusCodeSame(403);
        $this->em->getConnection()->update('account_access', ['expires_at' => time()-1], ['user_id' => $target]);
        self::assertSame('Standard', $read()['account']['plan']['name']);
        $this->client->request('GET', '/api/statistic/user-ratings');
        self::assertResponseIsSuccessful();
        $write($grant);
        $write(['action' => 'group', 'name' => 'Tester', 'badge' => '#ab01F8']);
        $groups = [array_column($read()['groups'], 'id', 'name')['Tester']];
        $write(compact('target','groups') + ['action' => 'membership']);
        $this->client->request('GET', '/api/auth/me');
        $access = json_decode($this->client->getResponse()->getContent(), true)['access'];
        self::assertSame([['name' => 'Tester', 'badge' => '#ab01F8']], $access['testGroups']);
        self::assertArrayNotHasKey('groups', $access);
        $rule = compact('key','groups') + ['action' => 'rule'];
        $write($rule + ['state' => 'beta', 'requiresPlan' => false]);
        $this->client->request('GET', '/api/statistic/user-ratings');
        self::assertResponseIsSuccessful();
        $write($rule + ['state' => 'beta', 'requiresPlan' => true]);
        self::assertNull($read()['account']['features'][$key]['reason']);
        $write($rule + ['state' => 'released']);
        $write(compact('target','key') + ['action' => 'exception', 'kind' => 'regular']);
        self::assertSame('Einzelfreigabe', $read()['account']['features'][$key]['reason']);
        $write($rule + ['state' => 'disabled']);
        self::assertNull($read()['account']['features'][$key]['reason']);
        $write(['action' => 'plan', 'name' => 'Basis', 'archived' => true, 'id' => $id]);
        self::assertSame('Basis', $read()['account']['plan']['name']);
        $write($grant, 409);
        $write(compact('target') + ['action' => 'grant']);
        self::assertSame('Standard', $read()['account']['plan']['name']);
        $write(['action' => 'plan', 'name' => 'Anderer Standard', 'fallback' => true, 'features' => [$key]]);
        self::assertSame('Anderer Standard', $read()['account']['plan']['name']);
        $newId = array_column($read()['plans'], 'id', 'name')['Anderer Standard'];
        $write(['action' => 'plan', 'id' => $newId, 'name' => 'Anderer Standard', 'fallback' => true,
            'features' => ['activities.media']]);
        $this->client->request('GET', '/api/admin/audit');
        self::assertResponseIsSuccessful();
        $changes = json_decode($this->client->getResponse()->getContent(), true)['items'][0]['changes'];
        self::assertSame(['Aktivitäten je Medium'], $changes['added']);
        self::assertSame([$definitions[$key]['name']], $changes['removed']);
        self::assertCount(1, array_filter(array_column($read()['plans'], 'fallback')));
    }

    public function testAdminIsolationActionsAndPolicy(): void
    {
        [$otp, $codes, $used] = $this->enroll();
        $this->client->request('GET', '/api/admin/access');
        self::assertResponseStatusCodeSame(403);
        $this->post('/api/logout', [], 204);
        $this->adminLogin($codes[0]);
        $this->manage('disable', $codes[1], 409);
        $this->post('/api/admin/unlock', ['password' => self::PASSWORD, 'code' => $used], 403);
        $until = $this->post('/api/admin/unlock', ['password' => self::PASSWORD, 'code' => $otp->at(time()+30)])['until'];
        self::assertGreaterThan(time()+850, $until);
        $body = ['password' => self::PASSWORD, 'reason' => 'Test'];
        $own = '/api/admin/users/'.$this->user->getId();
        foreach (['demote', 'suspend', 'deactivate'] as $action) {
            $this->post($own.'/actions', $body + compact('action'), 403);
        }
        $target = (new User())->setUsername(uniqid('subject_'))->setTermsAccepted(true)
            ->setTermsAcceptedAt(new \DateTimeImmutable())->setPassword($this->user->getPassword());
        $this->em->persist($target);
        $this->em->flush();
        $path = '/api/admin/users/'.$target->getId();
        $this->post($path.'/actions', $body + ['action' => 'promote'], 409);
        $this->post($path.'/actions', $body + ['action' => 'reset'], 409);
        $this->post($path.'/actions', $body + ['action' => 'suspend', 'days' => 1, 'message' => 'Nachricht']);
        $notice = fn () => $this->em->getConnection()->fetchOne('SELECT suspension_message FROM user WHERE id=?', [$target->getId()]);
        self::assertSame('Nachricht', $notice());
        $this->client->request('GET', '/api/admin/users', ['q' => $target->getUsername(), 'status' => 'suspended', 'page' => 1]);
        self::assertResponseIsSuccessful();
        self::assertSame(1, json_decode($this->client->getResponse()->getContent(), true)['total']);
        $this->post($path.'/actions', $body + ['action' => 'activate']);
        self::assertNull($notice());
        $this->post($path.'/actions', $body + ['action' => 'suspend', 'days' => 1, 'message' => 'Nachricht']);
        $this->em->getConnection()->update('user', ['suspended_until' => time()-1], ['id' => $target->getId()]);
        $this->client->request('GET', $path);
        self::assertResponseIsSuccessful();
        $detail = json_decode($this->client->getResponse()->getContent(), true);
        self::assertSame('active', $detail['user']['status']);
        self::assertSame('expired', $detail['history'][0]['action']);
        self::assertNull($notice());
        $this->post($path.'/actions', $body + ['action' => 'revoke']);
        foreach ([$own, $path, '/api/admin/dashboard', '/api/admin/audit', '/api/admin/system'] as $url) {
            $this->client->request('GET', $url);
            self::assertResponseIsSuccessful();
            foreach ([$this->email, self::PASSWORD, $codes[0]] as $private) {
                self::assertStringNotContainsString($private, $this->client->getResponse()->getContent());
            }
        }
        $settings = $body + ['registration' => 'invite', 'invited' => $this->email, 'notice' => 'Hallo'];
        $this->post('/api/admin/system', $settings);
        $this->post('/api/admin/system', $settings, 409);
        $this->client->request('GET', '/api/site');
        self::assertJsonStringEqualsJsonString('{"registration":"invite","notice":"Hallo","maintenance":false,"rememberDays":30}', $this->client->getResponse()->getContent());
        $this->post('/api/admin/lock', []);
        $this->client->request('GET', '/api/admin/users');
        self::assertResponseStatusCodeSame(403);
        $this->client->request('GET', '/api/auth/me');
        self::assertResponseIsSuccessful();
    }

    public function testPasskeyRequiresOriginVerificationAndSingleUseChallenge(): void
    {
        [$sign, $id] = $this->passkey();
        [$other] = $this->passkey(label: 'Telefon', existing: 1);
        $this->post('/api/login/passkey', $sign('http://localhost:4201'), 401);
        $this->post('/api/login/passkey', $sign('http://localhost:4200', 1), 401);
        $proof = $sign();
        $this->post('/api/login/passkey', $proof);
        $this->post('/api/logout', [], 204);
        $this->post('/api/login/passkey', $proof, 401);
        $this->post('/api/login', $this->credentials());
        $this->post('/api/auth/passkeys/manage', ['password' => self::PASSWORD, 'remove' => $id]);
        $this->post('/api/logout', [], 204);
        $this->post('/api/login/passkey', $sign(), 401);
        $this->post('/api/login/passkey', $other());
        $events = self::getContainer()->get(SecurityEventRepository::class)->recent($this->user);
        $counts = array_count_values(array_column($events, 'type'));
        self::assertSame(2, $counts['passkey_added']);
        self::assertSame(1, $counts['passkey_removed']);
    }

    public function testVerifiedPasskeyCodePreferenceIsProtectedAndDoesNotAffectPasswords(): void
    {
        [$sign, $id, $codes] = $this->passkey(true);
        $challenge = $this->post('/api/login/passkey', $sign(), 202);
        $this->post('/api/login/mfa', $challenge + ['code' => $codes[1]]);
        $url = '/api/auth/passkeys/manage';
        $change = ['password' => self::PASSWORD, 'requirePasskeyCode' => false];
        $this->post($url, $change + ['code' => $codes[1]], 403);
        $this->post($url, $change + ['code' => $codes[2]]);
        $this->post($url, ['password' => self::PASSWORD, 'remove' => $id], 403);
        $this->post('/api/logout', [], 204);
        $this->post('/api/login', $this->credentials(), 202);
        $this->post('/mobile/api/login', $this->credentials(), 202);
        $this->post('/api/login/passkey', $sign('http://localhost:4200', 1), 401);
        $this->post('/api/login/passkey', $sign());
        $this->client->request('GET', '/api/auth/passkeys');
        self::assertFalse(json_decode($this->client->getResponse()->getContent(), true)['requirePasskeyCode']);
        $this->post($url, ['requirePasskeyCode' => true, 'code' => $codes[3]] + $change);
        $this->post('/api/logout', [], 204);
        $this->post('/api/login/passkey', $sign(), 202);
    }

    public function testPasskeyStillRequiresSecondFactor(): void
    {
        [$sign, $id, $codes] = $this->passkey(true);
        $challenge = $this->post('/api/login/passkey', $sign(), 202);
        $this->client->request('GET', '/api/auth/passkeys');
        self::assertResponseStatusCodeSame(401);
        $this->post('/api/login/mfa', $challenge + ['code' => $codes[0]], 401);
        $this->post('/api/login/mfa', $challenge + ['code' => $codes[1]]);
        $this->post('/api/auth/passkeys/manage', ['password' => self::PASSWORD, 'remove' => $id, 'code' => $codes[2]]);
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
        $message = end($messages);
        self::assertInstanceOf(\Symfony\Component\Mime\Email::class, $message);
        self::assertSame(1, preg_match('~/auth/recover#([a-f0-9]{64})~', $message->getTextBody() ?? '', $match));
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
