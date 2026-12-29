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

namespace App\Controller\API\TracklistTag;

use App\Controller\API\Traits\ConditionalResponseTrait;
use App\Entity\User;
use App\Enum\Feature\ActivityFeature;
use App\Enum\Feature\TagFeature;
use App\Model\Request\Activity\WatchActivitiesRequestDto;
use App\Model\Request\TracklistTag\CreateTracklistTagRequestDto;
use App\Model\Request\TracklistTag\UpdateTracklistTagRequestDto;
use App\Service\TracklistTag\TracklistTagService;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\MapQueryString;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;
use Symfony\Component\Security\Http\Attribute\IsGranted;

class TracklistTagController extends AbstractController
{
    use ConditionalResponseTrait;

    public function __construct(
        private readonly TracklistTagService $tracklistTagService
    ){}

    #[Route(
        path: '/api/tags/{tagId}/activities',
        name: 'get_tracklist_tag_activities',
        requirements: ['tagId' => '[1-9]\d*'],
        methods: ['GET'],
    )]
    #[IsGranted(ActivityFeature::TAGS->value)]
    public function getActivities(
        #[CurrentUser] User $user,
        int $tagId,
        #[MapQueryString(validationFailedStatusCode: Response::HTTP_UNPROCESSABLE_ENTITY)]
        WatchActivitiesRequestDto $request = new WatchActivitiesRequestDto(),
    ): JsonResponse {
        return $this->json($this->tracklistTagService->getActivities($user, $tagId, $request));
    }

    #[Route(
        path: '/api/tags/{tagId}',
        name: 'get_tracklist_tag',
        requirements: ['tagId' => '\d+'],
        methods: ['GET'],
    )]
    #[IsGranted(TagFeature::READ->value)]
    public function getTracklistTagEndpoint(
        #[CurrentUser] User $user,
        int $tagId
    ): JsonResponse
    {
        return $this->json($this->tracklistTagService->getTracklistTag(
            user: $user,
            id: $tagId
        ));
    }

    #[Route(
        path: '/api/tags',
        name: 'get_all_tracklist_tags',
        methods: ['GET'],
    )]
    #[IsGranted(TagFeature::READ->value)]
    public function getAllTracklistTagsEndpoint(#[CurrentUser] User $user): JsonResponse
    {
        return $this->json($this->tracklistTagService->getAllTracklistTags($user));
    }

    #[Route(
        path: '/api/tags/overview',
        name: 'get_tracklist_tag_overview',
        methods: ['GET'],
    )]
    #[IsGranted(TagFeature::READ->value)]
    public function getTagOverviewEndpoint(#[CurrentUser] User $user): JsonResponse
    {
        return $this->json($this->tracklistTagService->getTagOverview($user));
    }

    #[Route(
        path: '/api/tags/{tagId}/tracklists',
        name: 'get_tracklist_tag_with_tracklists',
        requirements: ['tagId' => '\d+'],
        methods: ['GET'],
    )]
    #[IsGranted(TagFeature::READ->value)]
    public function getTracklistTagWithTracklistsEndpoint(
        #[CurrentUser] User $user,
        int $tagId
    ): JsonResponse
    {
        $response = $this->tracklistTagService->getTracklistTagWithTracklists(
            user: $user,
            id: $tagId
        );

        return $this->json(
            data: $response,
            status: Response::HTTP_OK
        );
    }

    #[Route(
        path: '/api/tags/tracklists',
        name: 'get_all_tracklist_tags_with_tracklists',
        methods: ['GET'],
    )]
    #[IsGranted(TagFeature::READ->value)]
    public function getAllTracklistTagsWithTracklistsEndpoint(#[CurrentUser] User $user): JsonResponse
    {
        $response = $this->tracklistTagService->getAllTracklistTagsWithTracklists($user);

        return $this->json(
            data: $response,
            status: Response::HTTP_OK
        );
    }

    #[Route(
        path:'/api/tags',
        name: 'create_tracklist_tag',
        methods: ['POST'],
    )]
    #[IsGranted(TagFeature::CREATE->value)]
    public function createTracklistTagEndpoint(
        #[MapRequestPayload] CreateTracklistTagRequestDto $dto,
        #[CurrentUser] User $user,
        Request $request,
    ): Response
    {
        $tagResponse = $this->tracklistTagService->createTracklistTag(
            user:$user,
            dto:$dto
        );

        return $this->createConditionalResponse(
            request: $request,
            data: $tagResponse,
            successStatus: Response::HTTP_CREATED
        );
    }

    #[Route(
        path: '/api/tags/{tagId}',
        name: 'update_tracklist_tag',
        requirements: ['tagId' => '\d+'],
        methods: ['PATCH'],
    )]
    #[IsGranted(TagFeature::UPDATE->value)]
    public function updateTracklistTagEndpoint(
        int $tagId,
        #[MapRequestPayload] UpdateTracklistTagRequestDto $dto,
        #[CurrentUser] User $user,
        Request $request,
    ): Response
    {
        $tagResponse = $this->tracklistTagService->updateTracklistTag(
            id: $tagId,
            user: $user,
            dto: $dto,
            requestData: $request->toArray()
        );

        return $this->createConditionalResponse(
            request: $request,
            data: $tagResponse,
            successStatus: Response::HTTP_OK
        );
    }

    #[Route(
        path: '/api/tags/{tagId}',
        name: 'delete_tracklist_tag',
        requirements: ['tagId' => '\d+'],
        methods: ['DELETE'],
    )]
    #[IsGranted(TagFeature::DELETE->value)]
    public function deleteTracklistTagEndpoint(
        int $tagId,
        #[CurrentUser] User $user,
    ): JsonResponse
    {
        $this->tracklistTagService->deleteTracklistTag(
            id: $tagId,
            user: $user
        );

        return $this->json(
            data: null,
            status: Response::HTTP_NO_CONTENT
        );
    }
}
