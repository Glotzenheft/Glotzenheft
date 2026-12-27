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


namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;
use Symfony\Component\Serializer\Attribute\Ignore;

#[ORM\Entity]
class AccountMfa
{
    #[ORM\Id, ORM\OneToOne]
    #[ORM\JoinColumn(onDelete: 'CASCADE')]
    public private(set) User $user;

    #[ORM\Column]
    #[Ignore]
    public private(set) string $ciphertext;

    #[ORM\Column]
    #[Ignore]
    public private(set) int $lastStep;

    #[ORM\Column(options: ['default' => true])]
    public private(set) bool $requirePasskeyCode = true;

    /** @var list<string> */
    #[ORM\Column(type: 'json')]
    #[Ignore]
    public private(set) array $recovery;
}
