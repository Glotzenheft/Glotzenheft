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

use Symfony\Component\Security\Core\Authentication\AuthenticationMethod;
use Symfony\Component\Security\Core\Authentication\Token\TokenInterface;
use Symfony\Component\Security\Core\Authorization\Voter\Vote;
use Symfony\Component\Security\Core\Authorization\Voter\Voter;

/** @extends Voter<string, mixed> */
final class AccountActionVoter extends Voter
{
    public const CHANGE_PASSWORD = 'change_password';
    public const DELETE_ACCOUNT = 'delete_account';
    public const CONFIRMATION = 'account_confirmation';

    protected function supports(string $attribute, mixed $subject): bool
    {
        return in_array($attribute, [self::CHANGE_PASSWORD, self::DELETE_ACCOUNT], true);
    }

    protected function voteOnAttribute(string $attribute, mixed $subject, TokenInterface $token, ?Vote $vote = null): bool
    {
        // A recent login alone is insufficient. Require this action's explicit password proof.
        $proof = $token->getAuthenticationProofs()[AuthenticationMethod::PASSWORD] ?? null;
        if ($proof !== null && time() - $proof <= 300 && $token->hasAttribute(self::CONFIRMATION)
            && $token->getAttribute(self::CONFIRMATION) === [$attribute, $proof]) {
            return true;
        }

        $vote?->requestReAuthentication($attribute);
        return false;
    }
}
