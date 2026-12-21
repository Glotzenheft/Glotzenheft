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

namespace App\Model\Request\Activity;

use App\Enum\ActivitySortOrder;
use App\Enum\MediaType;
use App\Enum\TracklistActivityType;
use Symfony\Component\Serializer\Attribute\SerializedName;
use Symfony\Component\Validator\Constraints as Assert;

final readonly class TracklistActivitiesRequestDto extends ActivityPageRequestDto
{
    public function __construct(
        int $page = 1,
        int $itemsPerPage = 50,
        string $search = '',
        ActivitySortOrder $sortOrder = ActivitySortOrder::Newest,
        #[SerializedName('media_type')]
        public ?MediaType $mediaType = null,
        #[SerializedName('event_type')]
        public ?TracklistActivityType $eventType = null,
        #[SerializedName('date_from')]
        #[Assert\Date]
        public ?string $dateFrom = null,
        #[SerializedName('date_to')]
        #[Assert\Date]
        #[Assert\GreaterThanOrEqual(propertyPath: 'dateFrom')]
        public ?string $dateTo = null,
        #[SerializedName('is_rewatching')]
        public ?bool $isRewatching = null,
    ) {
        parent::__construct($page, $itemsPerPage, $search, $sortOrder);
    }
}
