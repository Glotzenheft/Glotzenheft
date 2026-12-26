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

use App\Model\Request\User\PasskeyProofDto;
use Symfony\Component\Validator\Constraints as Assert;

final readonly class AdminActionDto
{
    public function __construct(
        #[Assert\Choice(choices: ['promote', 'demote', 'suspend', 'deactivate', 'activate', 'revoke', 'device', 'reset'])]
        public string $action = '',
        #[Assert\NotBlank(normalizer: 'trim'), Assert\Length(max: 300)] public string $reason = '',
        #[Assert\Length(max: 4096)] public string $password = '',
        #[Assert\Length(max: 80)] public string $device = '',
        #[Assert\Range(min: 0, max: 365)] public int $days = 0,
        #[Assert\Length(max: 500)] public string $message = '',
        #[Assert\Valid] public ?PasskeyProofDto $proof = null,
    ) {}

    public function supportsPasskey(): bool
    {
        return in_array($this->action, ['suspend', 'deactivate', 'activate'], true);
    }

    public function passkeyPurpose(int $target): string
    {
        $fields = get_object_vars($this);
        unset($fields['password'], $fields['proof']);
        return 'user:'.$target.':'.hash('sha256', json_encode($fields, JSON_THROW_ON_ERROR));
    }
}
