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

namespace App\Service\Authorization;

use App\Entity\User;
use App\Enum\AccountStatus;

/** Only constructed after successful password or WebAuthn verification. */
final readonly class BlockedLogin
{
    public string $error;
    public ?int $until;
    public ?string $message;

    public function __construct(User $user)
    {
        $this->error = match ($user->getAccountStatus()) {
            AccountStatus::SUSPENDED => 'account_suspended',
            AccountStatus::DEACTIVATED => 'account_deactivated',
            default => throw new \LogicException('Expected blocked account'),
        };
        $this->until = $user->suspendedUntil;
        $this->message = $user->suspensionMessage;
    }
}
