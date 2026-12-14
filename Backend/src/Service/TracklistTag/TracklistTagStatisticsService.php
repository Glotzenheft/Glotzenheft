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

namespace App\Service\TracklistTag;

use App\Enum\TracklistStatus;
use App\Model\Response\TracklistTag\TracklistTagStatisticsResponseDto;
use App\Model\Response\TracklistTag\TracklistTracklistTagResponseDto;

final class TracklistTagStatisticsService
{
    /** @param TracklistTracklistTagResponseDto[] $tracklists */
    public function summarize(array $tracklists): TracklistTagStatisticsResponseDto
    {
        $statuses = array_fill_keys(array_column(TracklistStatus::cases(), 'value'), 0);
        $ratings = array_fill(1, 10, 0);
        $sum = 0;
        $rated = 0;
        foreach ($tracklists as $tracklist) {
            ++$statuses[$tracklist->tracklistStatus->value];
            $rating = $tracklist->tracklistRating;
            if ($rating !== null) {
                $ratings[$rating] = ($ratings[$rating] ?? 0) + 1;
                $sum += $rating;
                ++$rated;
            }
        }

        return new TracklistTagStatisticsResponseDto(
            totalTracklists: count($tracklists),
            ratedTracklists: $rated,
            unratedTracklists: count($tracklists) - $rated,
            averageRating: $rated ? round($sum / $rated, 2) : null,
            statusDistribution: $statuses,
            ratingDistribution: $ratings,
        );
    }
}
