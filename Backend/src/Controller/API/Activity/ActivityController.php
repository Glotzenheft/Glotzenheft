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

namespace App\Controller\API\Activity;

use App\Entity\User;
use App\Enum\Feature\ActivityFeature;
use App\Model\Request\Activity\TracklistActivitiesRequestDto;
use App\Model\Request\Activity\WatchActivitiesRequestDto;
use App\Service\Activity\TracklistActivityService;
use App\Service\Activity\WatchActivityService;
use Doctrine\DBAL\Exception as DatabaseException;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\MapQueryString;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;
use Symfony\Component\Security\Http\Attribute\IsGranted;

class ActivityController extends AbstractController
{
    #[Route('/api/user-activities', name: 'get_user_activities', methods: ['GET'])]
    #[Route('/api/activities/watch', name: 'get_watch_activities', methods: ['GET'])]
    #[IsGranted(ActivityFeature::WATCH->value)]
    public function watch(
        #[CurrentUser] User $user,
        WatchActivityService $service,
        #[MapQueryString(validationFailedStatusCode: Response::HTTP_UNPROCESSABLE_ENTITY)]
        WatchActivitiesRequestDto $request = new WatchActivitiesRequestDto(),
    ): JsonResponse {
        try {
            return $this->json($service->getActivities($user, $request));
        } catch (DatabaseException) {
            return $this->json('Database error occurred.', Response::HTTP_INTERNAL_SERVER_ERROR);
        }
    }

    #[Route('/api/activities/tracklists', name: 'get_tracklist_activities', methods: ['GET'])]
    #[IsGranted(ActivityFeature::TRACKLISTS->value)]
    public function tracklists(
        #[CurrentUser] User $user,
        TracklistActivityService $service,
        #[MapQueryString(validationFailedStatusCode: Response::HTTP_UNPROCESSABLE_ENTITY)]
        TracklistActivitiesRequestDto $request = new TracklistActivitiesRequestDto(),
    ): JsonResponse {
        try {
            return $this->json($service->getActivities($user, $request));
        } catch (DatabaseException) {
            return $this->json('Database error occurred.', Response::HTTP_INTERNAL_SERVER_ERROR);
        }
    }
}
