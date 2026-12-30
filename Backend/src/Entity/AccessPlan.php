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
class AccessPlan
{
    #[ORM\Id, ORM\GeneratedValue, ORM\Column]
    public private(set) int $id;
    #[ORM\Column(length: 64, unique: true)]
    public private(set) string $name;
    #[ORM\Column(unique: true, nullable: true)]
    public private(set) ?bool $fallback;
    #[ORM\Column]
    public private(set) bool $archived;
    /** @var array<string,mixed> */
    #[ORM\Column(type: 'json')]
    public private(set) array $settings;
}
