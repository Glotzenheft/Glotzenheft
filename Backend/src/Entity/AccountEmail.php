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
#[ORM\UniqueConstraint(name: 'uniq_verified_email', columns: ['address'])]
#[ORM\UniqueConstraint(name: 'uniq_reset_digest', columns: ['reset_digest'])]
class AccountEmail
{
    #[ORM\Id, ORM\OneToOne]
    #[ORM\JoinColumn(onDelete: 'CASCADE')]
    public User $user;

    #[ORM\Column(length: 254, nullable: true)]
    public ?string $address = null;

    #[ORM\Column(nullable: true)]
    public ?int $verifiedAt = null;

    #[ORM\Column(length: 64, nullable: true), Ignore]
    public private(set) ?string $resetDigest = null;

    #[ORM\Column(nullable: true), Ignore]
    public private(set) ?int $resetExpiresAt = null;

    #[ORM\Column(nullable: true), Ignore]
    public private(set) ?int $resetVersion = null;

    #[ORM\Column(options: ['default' => false])]
    public private(set) bool $requireEmailCode = false;

    #[ORM\Column(length: 20, options: ['default' => 'add'])]
    public private(set) string $purpose = 'add';

    #[ORM\Column(length: 254, nullable: true)]
    public ?string $pending = null;

    #[ORM\Column(length: 64, nullable: true)]
    #[Ignore]
    public private(set) ?string $digest = null;

    #[ORM\Column(nullable: true)]
    public private(set) ?int $expiresAt = null;

    #[ORM\Column]
    public private(set) int $failures = 0;
}
