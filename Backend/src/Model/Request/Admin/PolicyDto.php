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

final readonly class PolicyDto
{
    public function __construct(
        #[Assert\Length(max: 4096)] public string $password = '',
        #[Assert\Valid] public ?\App\Model\Request\User\PasskeyProofDto $proof = null,
        #[Assert\Choice(choices: ['open', 'verified', 'invite', 'closed'])] public string $registration = '',
        public bool $maintenance = false,
        #[Assert\Length(max: 240)] public string $notice = '',
        #[Assert\Choice(choices: [5, 10, 15])] public int $minutes = 15,
        #[Assert\Choice(choices: [15, 30, 60])] public int $idle = 60,
        #[Assert\Choice(choices: [1, 7, 14, 30])] public int $rememberDays = 30,
        #[Assert\Length(max: 4000)] public string $invited = '',
        #[Assert\NotBlank, Assert\Length(max: 300)] public string $reason = '',
        #[Assert\PositiveOrZero] public int $revision = 0,
    ) {}

    public function passkeyPurpose(): string
    {
        $fields = get_object_vars($this);
        unset($fields['password'], $fields['proof']);
        return 'system:'.hash('sha256', json_encode($fields, JSON_THROW_ON_ERROR));
    }
}
