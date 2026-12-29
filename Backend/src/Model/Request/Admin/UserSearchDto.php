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

namespace App\Model\Request\Admin;

use Symfony\Component\Validator\Constraints as Assert;

final readonly class UserSearchDto
{
    public function __construct(
        #[Assert\Range(min: 1, max: 10000000)] public int $page = 1,
        #[Assert\Length(max: 180)] public string $q = '',
        #[Assert\Choice(choices: ['', 'active', 'pending_verification', 'suspended', 'deactivated'])] public string $status = '',
        #[Assert\Choice(choices: ['', 'admin', 'user'])] public string $role = '',
        #[Assert\Choice(choices: ['', 'mfa', 'none', 'passkey', 'verified'])] public string $security = '',
        #[Assert\Positive] public ?int $plan = null,
        #[Assert\Choice(choices: ['plan', 'new', 'old', 'name', 'login', 'id'])] public string $sort = 'new',
    ) {}
}
