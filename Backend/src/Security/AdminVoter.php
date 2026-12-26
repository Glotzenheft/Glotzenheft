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

namespace App\Security;

use App\Entity\User;
use App\Enum\UserRole;
use App\Repository\AccountMfaRepository;
use Symfony\Component\HttpFoundation\RequestStack;
use Symfony\Component\Security\Core\Authentication\Token\TokenInterface;
use Symfony\Component\Security\Core\Authorization\Voter\Vote;
use Symfony\Component\Security\Core\Authorization\Voter\Voter;

/** @extends Voter<string,mixed> */
final class AdminVoter extends Voter
{
    public const RIGHTS = ['ADMIN_ACCESS', 'USER_VIEW', 'USER_SUSPEND', 'USER_MANAGE_ROLES',
        'USER_REVOKE_SESSIONS', 'USER_RECOVERY', 'AUDIT_VIEW', 'SYSTEM_MANAGE'];

    public function __construct(private RequestStack $requests, private AccountMfaRepository $mfa) {}

    protected function supports(string $attribute, mixed $subject): bool
    {
        return in_array($attribute, self::RIGHTS, true);
    }

    protected function voteOnAttribute(string $attribute, mixed $subject, TokenInterface $token, ?Vote $vote = null): bool
    {
        $actor = $token->getUser();
        $request = $this->requests->getCurrentRequest();
        if (!$actor instanceof User || !$request?->hasSession() || !str_starts_with($request->getPathInfo(), '/api/admin/')
            || !in_array(UserRole::ADMIN->value, $actor->getRoles(), true) || !$actor->getAccountStatus()->allowsLogin()) {
            return false;
        }
        $session = $request->getSession();
        $grant = $session->get('admin_grant');
        if (!$session->get('device_id') || !is_array($grant) || $grant['until'] <= time()
            || $grant['user'] !== $actor->getId() || $grant['version'] !== $actor->getSessionVersion()
            || $grant['device'] !== $session->get('device_id') || !$this->mfa->find((int) $actor->getId())) {
            return false;
        }
        return !$subject instanceof User || $actor->getId() !== $subject->getId();
    }
}
