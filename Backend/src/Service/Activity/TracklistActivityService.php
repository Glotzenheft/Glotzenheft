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

namespace App\Service\Activity;

use App\Entity\User;
use App\Model\Request\Activity\TracklistActivitiesRequestDto;
use App\Model\Response\Activity\TracklistActivitiesResponseDto;
use App\Repository\TracklistActivityRepository;

final readonly class TracklistActivityService
{
    public function __construct(private TracklistActivityRepository $repository) {}

    public function getActivities(User $user, TracklistActivitiesRequestDto $request): TracklistActivitiesResponseDto
    {
        $total = $this->repository->countByUser($user, $request);
        $pages = (int) ceil($total / $request->itemsPerPage);
        $results = $request->page <= $pages ? $this->repository->findByUser($user, $request) : [];
        $days = [];
        if ($results !== []) {
            // Include the full boundary days even when the page cuts through a day.
            $first = substr($results[0]->date, 0, 10);
            $last = substr($results[array_key_last($results)]->date, 0, 10);
            $days = $this->repository->summarizeDays($user, $request, min($first, $last), max($first, $last));
        }

        return new TracklistActivitiesResponseDto($request->page, $pages, $total, $results, $days);
    }
}
