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

namespace Tests\App\Model;

use App\Entity\Media;
use App\Entity\Tracklist;
use App\Entity\TracklistSeason;
use App\Enum\MediaType;
use App\Model\Response\Tracklist\Search\TracklistSearchResponseDto;
use PHPUnit\Framework\TestCase;

final class TracklistSearchResponseDtoTest extends TestCase
{
    public function testSearchIncludesCustomSeasonAndPart(): void
    {
        $media = (new Media())->setName('Serie')->setOriginalName('Series')->setType(MediaType::TV);
        $season = (new TracklistSeason())->setCustomSeasonNumber(1)->setCustomPartNumber(2);
        $tracklist = $this->createStub(Tracklist::class);
        $tracklist->method('getId')->willReturn(42);
        $tracklist->method('getTracklistName')->willReturn('Meine Serie');
        $tracklist->method('getMedia')->willReturn($media);
        $tracklist->method('getTracklistSeason')->willReturn($season);

        $result = TracklistSearchResponseDto::fromEntity($tracklist);

        self::assertSame(1, $result->customSeasonNumber);
        self::assertSame(2, $result->customPartNumber);
    }
}
