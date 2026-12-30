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

namespace App\Service\Admin;

use App\Entity\User;
use App\Model\Request\Admin\AccessChangeDto;
use App\Service\Feature\FeatureAdministration;
use App\Enum\AccountStatus;
use App\Enum\UserRole;
use App\Model\Request\Admin\AdminActionDto;
use App\Model\Request\Admin\PolicyDto;
use App\Model\Request\Admin\UnlockDto;
use App\Repository\AccountEmailRepository;
use App\Repository\AccountMfaRepository;
use App\Repository\AdminRepository;
use App\Repository\UserRepository;
use App\Service\Authorization\AuthenticatorCodes;
use App\Service\Authorization\CredentialLimiter;
use App\Service\Authorization\DeviceSessions;
use App\Service\Authorization\Passkeys;
use App\Service\Authorization\PasswordRecovery;
use Doctrine\DBAL\LockMode;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\HttpKernel\Exception\UnprocessableEntityHttpException;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;
use Symfony\Component\Security\Core\Authorization\AuthorizationCheckerInterface;

final readonly class Administration
{
    public const RENEW_PURPOSE = 'admin.renew';

    private const RIGHTS = [
        'promote' => 'USER_MANAGE_ROLES', 'demote' => 'USER_MANAGE_ROLES',
        'suspend' => 'USER_SUSPEND', 'activate' => 'USER_SUSPEND', 'deactivate' => 'USER_SUSPEND',
        'revoke' => 'USER_REVOKE_SESSIONS', 'device' => 'USER_REVOKE_SESSIONS', 'reset' => 'USER_RECOVERY',
    ];

    public function __construct(
        private EntityManagerInterface $em,
        private AdminRepository $repo,
        private UserRepository $users,
        private AccountMfaRepository $factors,
        private AccountEmailRepository $emails,
        private PasswordRecovery $recovery,
        private AuthenticatorCodes $codes,
        private Passkeys $keys,
        private CredentialLimiter $limits,
        private UserPasswordHasherInterface $hasher,
        private AuthorizationCheckerInterface $access,
        private DeviceSessions $sessions,
        private FeatureAdministration $features,
    ) {}

    public function changeAccess(User $actor, Request $request, AccessChangeDto $data): void
    {
        $this->change($actor, $data->target, 'access.'.$data->action,
            function () use ($actor, $request, $data) {
                if (!$data->proof) {
                    $this->proof($actor, $data->password);
                } elseif (!$this->keys->login($data->proof, $request, $actor, $data->passkeyPurpose()) instanceof User) {
                    throw new AccessDeniedHttpException();
                }
            },
            fn () => $this->features->apply($actor, $data));
    }

    private function proof(User $actor, #[\SensitiveParameter] string $password): void
    {
        $limit = $this->limits->password($actor->getUserIdentifier());
        if (!$this->hasher->isPasswordValid($actor, $password)) {
            throw new AccessDeniedHttpException();
        }
        $limit->reset();
    }

    public function unlock(User $actor, Request $request, UnlockDto $data): int
    {
        $session = $request->getSession();
        $session->remove('admin_grant');
        $id = (int) $actor->getId();
        try {
            if (!$data->proof) {
                $this->proof($actor, $data->password);
            }
            $valid = $data->proof
                ? $this->keys->login($data->proof, $request, $actor) instanceof User
                : $this->factors->locked($id, $actor->getSessionVersion(), fn (?array $factor) =>
                    $factor && preg_match('/^[0-9]{6}$/D', $data->code) && $this->codes->consume($id, $factor, $data->code));
            if (!$session->get('device_id') || !$valid) {
                throw new AccessDeniedHttpException();
            }
        } catch (HttpExceptionInterface $e) {
            $this->repo->record($actor, null, 'unlock_failed');
            throw $e;
        }
        $until = time() + 60 * $this->repo->policy()['minutes'];
        $this->repo->record($actor, null, 'unlock');
        $session->migrate(true);
        $session->set('admin_grant', [
            'user' => $id, 'version' => $actor->getSessionVersion(), 'device' => $session->get('device_id'), 'until' => $until,
        ]);
        return $until;
    }

    public function renew(User $actor, Request $request, UnlockDto $data): int
    {
        $session = $request->getSession();
        $grant = $session->get('admin_grant');
        $this->change($actor, null, 'renew', function () use ($actor, $request, $data) {
            if (!$data->proof) {
                $this->proof($actor, $data->password);
            } elseif (!$this->keys->login($data->proof, $request, $actor, self::RENEW_PURPOSE) instanceof User) {
                throw new AccessDeniedHttpException();
            }
        }, function (array $policy) use ($actor, &$grant) {
            // change() rechecks the active grant after the proof, under lock.
            $grant['until'] = time() + 60 * $policy['minutes'];
            $this->repo->record($actor, null, 'renew');
        });
        $session->set('admin_grant', $grant);
        return $grant['until'];
    }

    public function bootstrap(string $username): void
    {
        $this->em->wrapInTransaction(function () use ($username) {
            $this->repo->policy(true);
            $user = $this->users->findOneBy(['username' => $username]);
            if (!$user || $user->getUsername() !== $username || $this->repo->adminCount() !== 0) {
                throw new ConflictHttpException();
            }
            $this->em->refresh($user, LockMode::PESSIMISTIC_WRITE);
            $this->promote($user);
            $this->sessions->revoke($user, null);
            $this->repo->record(null, $user->getId(), 'bootstrap', 'Ersteinrichtung über CLI');
        });
    }

    private function promote(User $user): void
    {
        if (!$user->getAccountStatus()->allowsLogin() || !$this->factors->find((int) $user->getId(), true)
            || in_array('ROLE_ADMIN', $user->getRoles(), true)) {
            throw new ConflictHttpException();
        }
        $user->grantRole(UserRole::ADMIN);
    }

    // Serialize role changes and re-check the acting account under lock. A second
    // administrator cannot suspend the first while the first suspends the second.
    private function change(User $actor, ?int $id, string $action, callable $authorize, callable $write): void
    {
        try {
            $authorize();
            $this->em->getConnection()->transactional(function () use ($actor, $write) {
                $policy = $this->repo->policy(true);
                $version = $actor->getSessionVersion();
                $this->em->refresh($actor, LockMode::PESSIMISTIC_WRITE);
                if ($version !== $actor->getSessionVersion() || !$this->access->isGranted('ADMIN_ACCESS')) {
                    throw new AccessDeniedHttpException();
                }
                $write($policy);
                $this->em->flush();
            });
        } catch (HttpExceptionInterface $e) {
            $this->repo->record($actor, $id, $action.'_failed');
            throw $e;
        }
    }

    /** @return array<string,mixed> */
    private function state(User $user): array
    {
        return ['status' => $user->getAccountStatus()->value, 'roles' => $user->getRoles(), 'until' => $user->suspendedUntil];
    }

    /** @return array<string,mixed> */
    public function actionOptions(User $actor, int $id, Request $request, AdminActionDto $data): array
    {
        $target = $this->users->find($id) ?? throw new NotFoundHttpException();
        if (!$data->supportsPasskey() || !$this->access->isGranted('USER_SUSPEND', $target)) {
            throw new AccessDeniedHttpException();
        }
        $status = $target->getAccountStatus();
        if ($data->action === 'activate' ? !$status->isBlocked() : !$status->allowsLogin()) {
            throw new ConflictHttpException();
        }
        return $this->keys->options($request, $actor, $data->passkeyPurpose($id));
    }

    public function apply(User $actor, int $id, Request $request, AdminActionDto $data): void
    {
        $this->change($actor, $id, $data->action, function () use ($actor, $id, $request, $data) {
            if (!$data->proof) {
                if ($data->password === '') {
                    throw new UnprocessableEntityHttpException();
                }
                $this->proof($actor, $data->password);
            } elseif (!$data->supportsPasskey() || !$this->keys->login($data->proof, $request, $actor, $data->passkeyPurpose($id)) instanceof User) {
                throw new AccessDeniedHttpException();
            }
        }, function () use ($actor, $id, $request, $data) {
            $target = $this->em->find(User::class, $id, LockMode::PESSIMISTIC_WRITE) ?? throw new NotFoundHttpException();
            if (!$this->access->isGranted(self::RIGHTS[$data->action] ?? '', $target)) {
                throw new AccessDeniedHttpException();
            }
            $before = $this->state($target);
            $active = $target->getAccountStatus()->allowsLogin();
            switch ($data->action) {
                case 'promote':
                    $this->promote($target);
                    break;
                case 'demote':
                    if (!in_array('ROLE_ADMIN', $target->getRoles(), true)) {
                        throw new ConflictHttpException();
                    }
                    $target->revokeRole(UserRole::ADMIN);
                    break;
                case 'activate':
                    if (!$target->getAccountStatus()->isBlocked()) {
                        throw new ConflictHttpException();
                    }
                    $target->setAccountStatus(AccountStatus::ACTIVE);
                    break;
                case 'suspend':
                case 'deactivate':
                    if (!$active) {
                        throw new ConflictHttpException();
                    }
                    $target->setAccountStatus($data->action === 'suspend' ? AccountStatus::SUSPENDED : AccountStatus::DEACTIVATED,
                        $data->days ? time() + 86400 * $data->days : null, $data->message);
                    break;
                case 'device':
                    if (!$data->device || !$this->sessions->revoke($target, $data->device)) {
                        throw new ConflictHttpException();
                    }
                    break;
                case 'revoke':
                    $target->revokeSessions();
                    break;
                case 'reset':
                    $email = $this->emails->find($id);
                    if (!$active || !isset($email['address'], $email['verified_at'])) {
                        throw new ConflictHttpException();
                    }
                    $this->recovery->request($request, $email['address'], $id);
                    break;
            }
            if (!in_array($data->action, ['device', 'reset'], true)) {
                $this->sessions->revoke($target, null);
            }
            $this->repo->record($actor, $id, $data->action, $data->reason, ['before' => $before, 'after' => $this->state($target)]);
        });
    }

    public function configure(User $actor, Request $request, PolicyDto $data): void
    {
        $this->change($actor, null, 'policy', function () use ($actor, $request, $data) {
            if (!$data->proof) {
                $this->proof($actor, $data->password);
            } elseif (!$this->keys->login($data->proof, $request, $actor, $data->passkeyPurpose()) instanceof User) {
                throw new AccessDeniedHttpException();
            }
        }, function (array $before) use ($actor, $data) {
            if ($before['revision'] !== $data->revision) {
                throw new ConflictHttpException();
            }
            $addresses = array_unique(preg_split('/[\s,;]+/', strtolower($data->invited), flags: PREG_SPLIT_NO_EMPTY) ?: []);
            foreach ($addresses as $address) {
                if (!filter_var($address, FILTER_VALIDATE_EMAIL)) {
                    throw new UnprocessableEntityHttpException();
                }
            }
            $after = ['registration' => $data->registration, 'notice' => trim($data->notice),
                'maintenance' => $data->maintenance, 'minutes' => $data->minutes,
                'idle' => $data->idle, 'rememberDays' => $data->rememberDays,
                'invited' => implode("\n", $addresses), 'revision' => $data->revision + 1];
            $this->repo->save($after);
            $redact = static fn (array $settings) => array_diff_key($settings, ['invited' => true, 'notice' => true]);
            $this->repo->record($actor, null, 'policy', $data->reason, ['before' => $redact($before), 'after' => $redact($after)]);
        });
    }
}
