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

namespace App\Attribute;

use App\Enum\Feature;
use App\Enum\FeatureCategory;
use App\Enum\FeatureState;
use Attribute;

#[Attribute(Attribute::TARGET_CLASS_CONSTANT)]
final readonly class FeatureDefinition
{
    /** @param list<Feature> $requires */
    public function __construct(
        public string $name,
        public string $description,
        public FeatureCategory $category,
        public FeatureState $defaultState = FeatureState::DISABLED,
        public array $requires = [],
        public bool $publicSearch = false,
    ) {}
}
