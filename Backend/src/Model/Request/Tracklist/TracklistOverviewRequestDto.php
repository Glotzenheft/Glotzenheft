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

namespace App\Model\Request\Tracklist;

use Symfony\Component\Validator\Constraints as Assert;

readonly class TracklistOverviewRequestDto
{
    public const PAGE_SIZE = 24;

    public const STATUSES = ['watching', 'pausing', 'dropped', 'plan to watch', 'completed', 'skipping'];
    public const TYPES = ['movie', 'tv'];
    public const RATINGS = ['rated', 'unrated', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];
    public const FEATURES = [
        'language', 'subtitle', 'rewatching', 'tags', 'multipleTags', 'comment',
        'customPoster', 'customAirDate', 'startDate', 'finishDate', 'watched',
        'customSeason', 'customPart', 'episodeRange', 'poster', 'releaseDate', 'runtime', 'adult',
    ];
    public const SORT_FIELDS = [
        'tracklistName', 'mediaName', 'mediaOriginalName', 'releaseDate', 'episodeCount',
        'tracklistRating', 'tracklistStartDateTime', 'tracklistFinishDateTime',
        'createdAt', 'updatedAt', 'tagCount', 'watchedEpisodes', 'mediaRunTime',
    ];

    public function __construct(
        #[Assert\Positive]
        public int $page = 1,
        #[Assert\Length(max: 255)]
        public string $search = '',
        #[Assert\Choice(choices: self::STATUSES, multiple: true)]
        public array $status = [],
        #[Assert\Choice(choices: self::TYPES, multiple: true)]
        public array $mediaType = [],
        #[Assert\Choice(choices: self::RATINGS, multiple: true)]
        public array $rating = [],
        #[Assert\Choice(choices: self::FEATURES, multiple: true)]
        public array $features = [],
        #[Assert\Choice(choices: [...self::STATUSES, ...self::TYPES, ...self::RATINGS, ...self::FEATURES], multiple: true)]
        public array $exclude = [],
        #[Assert\Choice(choices: self::SORT_FIELDS)]
        public string $sortBy = 'tracklistName',
        #[Assert\Choice(choices: ['asc', 'desc'])]
        public string $sortOrder = 'asc',
    ) {}
}
