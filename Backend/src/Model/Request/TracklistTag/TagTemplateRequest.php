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

namespace App\Model\Request\TracklistTag;

use Symfony\Component\Validator\Constraints as Assert;

final readonly class TagTemplateRequest
{
    /** @param list<int> $tagIds */
    public function __construct(
        #[Assert\NotBlank(normalizer: 'trim')]
        #[Assert\Length(max: 100)]
        public string $name,
        #[Assert\Unique]
        #[Assert\All([new Assert\NotNull(), new Assert\Type('integer'), new Assert\Positive()])]
        public array $tagIds,
        #[Assert\Length(max: 2000)]
        public ?string $description = null,
        #[Assert\Regex('/^#[a-fA-F0-9]{6}$/D')]
        public ?string $color = null,
    ) {}
}
