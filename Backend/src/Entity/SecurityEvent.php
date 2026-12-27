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

use App\Enum\SecurityEventType;
use Doctrine\ORM\Mapping as ORM;

#[ORM\Entity]
#[ORM\Index(name: 'idx_security_history', columns: ['user_id', 'id'])]
#[ORM\Index(name: 'idx_login_failure', columns: ['type', 'occurred_at'])]
class SecurityEvent
{
    #[ORM\Id, ORM\GeneratedValue, ORM\Column]
    public private(set) ?int $id = null;

    public function __construct(
        #[ORM\ManyToOne]
        #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
        public readonly User $user,
        #[ORM\Column(length: 32, enumType: SecurityEventType::class)]
        public readonly SecurityEventType $type,
        #[ORM\Column]
        public readonly int $occurredAt,
        #[ORM\Column(length: 32, nullable: true)]
        public readonly ?string $failure = null,
        #[ORM\Column(length: 16, nullable: true)]
        public readonly ?string $channel = null,
    ) {}
}
