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

namespace App\Model\Request\User;

use Symfony\Component\Validator\Constraints as Assert;

final readonly class RegisterRequestDto
{
    public function __construct(
        #[Assert\Regex(pattern: '/\A[\p{L}\p{N}_]+\z/u')]
        #[Assert\Length(min: 1, max: 180)]
        public string $username = '',
        #[Assert\NotBlank]
        #[Assert\Length(min: 15, max: 128)]
        #[Assert\Regex(pattern: '/^\s*$/u', match: false)]
        public string $password = '',
        #[Assert\Email(mode: 'html5'), Assert\Length(max: 254)]
        public ?string $email = null,
        #[Assert\IsTrue]
        public bool $terms_accepted = false,
    ) {}
}
