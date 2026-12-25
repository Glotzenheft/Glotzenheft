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

namespace App\Model\Response\Activity;

use App\Enum\MediaType;
use App\Enum\TracklistActivityType;
use App\Enum\TracklistStatus;

final readonly class TracklistActivityResponseDto
{
    public function __construct(
        public TracklistActivityType $eventType,
        public string $date,
        public int $tracklistId,
        public string $tracklistName,
        public TracklistStatus $status,
        public ?string $startDate,
        public ?string $finishDate,
        public ?int $rating,
        public bool $isRewatching,
        public int $mediaId,
        public string $mediaTitle,
        public MediaType $mediaType,
        public ?string $customPosterPath,
        public ?string $seasonPosterPath,
        public ?string $mediaPosterPath,
        public bool $mediaAdult,
    ) {}
}
