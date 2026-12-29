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

use App\Entity\TracklistTag;
use App\Entity\TracklistTagTemplate;

final readonly class TagTemplateResponse
{
    /** @param list<TracklistTagLightResponseDto> $tags */
    private function __construct(
        public int $id,
        public string $name,
        public ?string $description,
        public ?string $color,
        public ?string $createdAt,
        public ?string $updatedAt,
        public array $tags,
    ) {}

    /** @param array<int, int>|null $counts */
    public static function fromEntity(TracklistTagTemplate $template, ?array $counts): self
    {
        return new self(
            $template->id, $template->name, $template->description, $template->color,
            $template->createdAt?->format('Y-m-d H:i:s'),
            $template->updatedAt?->format('Y-m-d H:i:s'),
            array_map(static fn(TracklistTag $tag) => TracklistTagLightResponseDto::fromEntity($tag, $counts),
                $template->visibleTags()),
        );
    }
}
