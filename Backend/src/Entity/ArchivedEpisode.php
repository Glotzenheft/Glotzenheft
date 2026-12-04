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

use App\Repository\ArchivedEpisodeRepository;
use DateTimeImmutable;
use Doctrine\ORM\Mapping as ORM;

#[ORM\Entity(repositoryClass: ArchivedEpisodeRepository::class)]
#[ORM\Index(name: 'IDX_ARCHIVED_EPISODE_USER', columns: ['user_id'])]
#[ORM\UniqueConstraint(name: 'uniq_archived_episode_sighting', columns: ['source_sighting_id'])]
class ArchivedEpisode
{
    #[ORM\Id, ORM\GeneratedValue, ORM\Column]
    private int $id;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private User $user;

    #[ORM\Column]
    private int $sourceSightingId;

    #[ORM\Column]
    private DateTimeImmutable $archivedAt;

    /** @var array<string, int|string|null> */
    #[ORM\Column(type: 'json')]
    private array $snapshot;

    public function getId(): int
    {
        return $this->id;
    }

    public function getArchivedAt(): DateTimeImmutable
    {
        return $this->archivedAt;
    }

    /** @return array<string, int|string|null> */
    public function getSnapshot(): array
    {
        return $this->snapshot;
    }
}
