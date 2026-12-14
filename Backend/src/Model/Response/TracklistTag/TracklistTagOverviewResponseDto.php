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

namespace App\Model\Response\TracklistTag;

use App\Enum\TracklistTagType;

final readonly class TracklistTagOverviewResponseDto
{
    /** @var array<string, list<TracklistTagLightResponseDto>> */
    public array $tagsByType;
    /** @var array<string, int> */
    public array $countsByType;
    public int $total;

    /** @param TracklistTagLightResponseDto[] $tags */
    public function __construct(array $tags)
    {
        $groups = array_fill_keys(array_column(TracklistTagType::cases(), 'value'), []);
        foreach ($tags as $tag) {
            $groups[$tag->tracklistTagType->value][] = $tag;
        }

        $this->tagsByType = $groups;
        $this->countsByType = array_map('count', $groups);
        $this->total = count($tags);
    }
}
