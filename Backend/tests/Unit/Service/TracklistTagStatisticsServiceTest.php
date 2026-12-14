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

namespace App\Tests\Unit\Service;

use App\Entity\Media;
use App\Entity\Tracklist;
use App\Enum\MediaType;
use App\Enum\TracklistStatus;
use App\Model\Response\TracklistTag\TracklistTracklistTagResponseDto;
use App\Service\TracklistTag\TracklistTagStatisticsService;
use PHPUnit\Framework\TestCase;

final class TracklistTagStatisticsServiceTest extends TestCase
{
    public function testCountsEachTracklistOfTheSameMediumAndOnlyAveragesRatings(): void
    {
        $media = $this->createStub(Media::class);
        $media->method('getId')->willReturn(7);
        $media->method('getName')->willReturn('Test');
        $media->method('getOriginalName')->willReturn('Test');
        $media->method('getType')->willReturn(MediaType::Movie);
        $rows = [];
        foreach ([8, 8, 9, null] as $i => $rating) {
            $tracklist = $this->createStub(Tracklist::class);
            $tracklist->method('getId')->willReturn($i + 1);
            $tracklist->method('getMedia')->willReturn($media);
            $tracklist->method('getTracklistName')->willReturn('Test');
            $tracklist->method('getStatus')->willReturn($i === 0 ? TracklistStatus::WATCHING : TracklistStatus::COMPLETED);
            $tracklist->method('getRating')->willReturn($rating);
            $rows[] = TracklistTracklistTagResponseDto::fromEntity($tracklist);
        }

        $summary = (new TracklistTagStatisticsService())->summarize($rows);
        self::assertSame(4, $summary->totalTracklists);
        self::assertSame(3, $summary->ratedTracklists);
        self::assertSame(1, $summary->unratedTracklists);
        self::assertSame(8.33, $summary->averageRating);
        self::assertSame(2, $summary->ratingDistribution[8]);
        self::assertSame(1, $summary->ratingDistribution[9]);
        self::assertSame(3, $summary->statusDistribution['completed']);
        self::assertSame(1, $summary->statusDistribution['watching']);
    }

    public function testEmptyTagHasNoAverage(): void
    {
        $summary = (new TracklistTagStatisticsService())->summarize([]);
        self::assertNull($summary->averageRating);
        self::assertSame(0, array_sum($summary->ratingDistribution));
        self::assertSame(0, array_sum($summary->statusDistribution));
    }
}
