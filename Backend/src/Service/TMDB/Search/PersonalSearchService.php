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

namespace App\Service\TMDB\Search;

use App\Entity\User;
use App\Enum\MediaType;
use App\Repository\TMDBGenreRepository;
use App\Repository\TracklistRepository;
use App\TmdbApi\Model\SearchMovie200Response;
use App\TmdbApi\Model\SearchTv200Response;

final readonly class PersonalSearchService
{
    public function __construct(
        private TMDBGenreRepository $genres,
        private TracklistRepository $tracklists,
    ) {}

    public function enrich(SearchMovie200Response|SearchTv200Response $page, MediaType $type, User $user): array
    {
        $data = (array) $page->jsonSerialize();
        $items = $data['results'] ?? [];
        $genreIds = [];
        foreach ($items as $item) {
            foreach ($item->genre_ids ?? [] as $id) {
                $genreIds[$id] = $id;
            }
        }

        $names = [];
        if ($genreIds) {
            foreach ($this->genres->findBy(['tmdbGenreID' => array_values($genreIds)]) as $genre) {
                $names[$genre->getTmdbGenreID()] = $genre->getName();
            }
        }

        $rows = $this->tracklists->findSearchTracklists($user, $type, array_column($items, 'id'));
        $counts = $type === MediaType::TV
            ? $this->tracklists->findWatchedEpisodesCountForTracklists(array_column($rows, 'id'))
            : [];

        $byMedia = [];
        foreach ($rows as $row) {
            $tmdbId = $row['tmdbId'];
            unset($row['tmdbId']);
            if ($type === MediaType::TV) {
                $row['watchedEpisodes'] = (int) ($counts[$row['id']] ?? 0);
            }
            $byMedia[$tmdbId][] = $row;
        }

        foreach ($items as $item) {
            $item->genres = [];
            foreach ($item->genre_ids ?? [] as $id) {
                if (isset($names[$id])) {
                    $item->genres[] = $names[$id];
                }
            }
            $item->tracklists = $byMedia[$item->id] ?? [];
        }
        $data['results'] = $items;

        return $data;
    }
}
