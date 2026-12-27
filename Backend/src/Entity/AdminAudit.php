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

#[ORM\Entity]
#[ORM\Index(name: 'idx_admin_target', columns: ['target', 'id'])]
class AdminAudit
{
    #[ORM\Id, ORM\Column, ORM\GeneratedValue]
    public private(set) int $id;
    #[ORM\Column(nullable: true)]
    public private(set) ?int $actor;
    #[ORM\Column(nullable: true)]
    public private(set) ?int $target;
    #[ORM\Column(length: 48)]
    public private(set) string $action;
    #[ORM\Column(length: 300)]
    public private(set) string $reason;
    /** @var array<string,mixed> */
    #[ORM\Column(type: 'json')]
    public private(set) array $changes;
    #[ORM\Column]
    public private(set) int $occurredAt;
}
