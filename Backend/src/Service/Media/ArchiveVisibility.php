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

namespace App\Service\Media;

use App\Entity\ArchivedEpisode;
use App\Entity\ArchivedSeason;
use App\Entity\User;
use App\Repository\MediaRepository;

final readonly class ArchiveVisibility
{
    public function __construct(private MediaRepository $media) {}

    /** @param list<ArchivedEpisode|ArchivedSeason> $entries */
    public function visibleEntries(User $user, array $entries): array
    {
        if (!$user->isSfwMode()) {
            return $entries;
        }

        // Old snapshots lack an adult flag. Only show entries with a known, visible parent series.
        $ids = array_column(array_map(static fn($entry) => $entry->getSnapshot(), $entries), 'seriesId');
        $visible = array_flip($this->media->nonAdultSeriesIds(array_values(array_unique($ids))));
        $result = [];
        foreach ($entries as $entry) {
            $snapshot = $entry->getSnapshot();
            if (!isset($visible[$snapshot['seriesId'] ?? null])) {
                continue;
            }
            if (isset($snapshot['tags'])) {
                $snapshot['tags'] = array_values(array_filter(
                    $snapshot['tags'], static fn(array $tag) => !($tag['isAdult'] ?? true)
                ));
            }
            $result[] = ['id' => $entry->getId(), 'archivedAt' => $entry->getArchivedAt(), 'snapshot' => $snapshot];
        }

        return $result;
    }
}
