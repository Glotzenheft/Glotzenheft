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

namespace App\Service\Tracklist;

use App\Entity\Media;
use App\Entity\Season;
use App\Entity\Tracklist;
use App\Entity\TracklistSeason;
use App\Entity\User;
use App\Model\Request\Tracklist\TracklistOverviewRequestDto;
use App\Model\Request\Tracklist\CreateTracklistDto;
use App\Model\Request\Tracklist\UpdateTracklistDto;
use App\Model\Response\Tracklist\Search\TracklistSearchResponseDto;
use App\Model\Response\Tracklist\Search\TracklistSearchPaginatedResponseDto;
use App\Model\Response\Tracklist\TracklistLightResponseDto;
use App\Model\Response\Tracklist\TracklistResponseDto;
use App\Model\Response\TracklistTag\TracklistTagLightResponseDto;
use App\Model\Response\TracklistTag\TracklistTracklistTagResponseDto;
use App\Repository\SeasonRepository;
use App\Repository\TracklistRepository;
use App\Service\TracklistTag\TracklistTagCounterService;
use App\Enum\Feature\TagFeature;
use App\Enum\Feature\TracklistFeature;
use App\Service\Feature\FeaturePermissions;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use App\Service\Traits\EntityValidationTrait;
use App\Service\WatchActivity\WatchActivitySynchronizer;
use DateTimeImmutable;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Throwable;

readonly class TracklistService
{
    use EntityValidationTrait;

    public function __construct(
        private TracklistRepository $tracklistRepository,
        private SeasonRepository    $seasonRepository,
        private EntityManagerInterface $entityManager,
        private WatchActivitySynchronizer $watchActivitySynchronizer,
        private TracklistTagCounterService $tagCounters,
        private FeaturePermissions $access,
    ){}

    private function tracklistResponse(Tracklist $tracklist, User $user): TracklistResponseDto
    {
        $tags = $this->access->allows((int) $user->getId(), TagFeature::READ->value)
            ? TracklistTagLightResponseDto::forTracklist($tracklist, $this->tagCounters->visibleCounts($user)) : [];
        return TracklistResponseDto::fromEntity($tracklist, tagDtos: $tags);
    }

    /** @return array{items: list<TracklistTracklistTagResponseDto>, total: int, filtered: int} */
    public function getOverview(User $user, TracklistOverviewRequestDto $query): array
    {
        $id = (int) $user->getId();
        $showTags = $this->access->allows($id, TagFeature::READ->value);
        $filtered = $query->status || $query->mediaType || $query->rating || $query->features || $query->exclude;
        $usesTags = $query->sortBy === 'tagCount' || array_intersect(['tags', 'multipleTags'], $query->features)
            || array_intersect(['tags', 'multipleTags'], $query->exclude);
        if (($query->search !== '' && !$this->access->allows($id, TracklistFeature::SEARCH->value))
            || ($filtered && !$this->access->allows($id, TracklistFeature::FILTERS->value))
            || ($usesTags && !$showTags)) {
            throw new AccessDeniedHttpException();
        }
        $page = $this->tracklistRepository->findOverviewPage($user, $query);
        $counts = $this->tracklistRepository->findWatchedEpisodesCountForTracklists(
            array_map(static fn(Tracklist $row) => $row->getId(), $page['items'])
        );
        $tagCounts = $showTags ? $this->tagCounters->visibleCounts($user) : null;
        $page['items'] = array_map(
            static fn(Tracklist $row) => TracklistTracklistTagResponseDto::fromEntity(
                $row, $counts[$row->getId()] ?? 0, includeTags: $showTags, visibleCounts: $tagCounts
            ),
            $page['items']
        );

        return $page;
    }

    /**
     * Get all tracklists of the user.
     *
     * @param User $user
     * @return array<TracklistLightResponseDto>
     */
    public function getUserTracklists(User $user): array
    {
        $tracklists = $this->tracklistRepository->findAllTracklistsByUserWithMediaAndTags(
            user: $user
        );

        $showTags = $this->access->allows((int) $user->getId(), TagFeature::READ->value);
        $counts = $showTags ? $this->tagCounters->visibleCounts($user) : null;
        return array_map(
            fn(Tracklist $tracklist) => TracklistLightResponseDto::fromEntity(
                $tracklist, tagDtos: $showTags ? TracklistTagLightResponseDto::forTracklist($tracklist, $counts) : []
            ),
            $tracklists
        );
    }

    /**
     * Get complete tracklist details based on its id.
     * Only returns the tracklist if the request is from the creator of the tracklist.
     *
     * @param int $tracklistId
     * @param User $user
     * @return TracklistResponseDto
     */
    public function getTracklist(
        int $tracklistId,
        User $user
    ): TracklistResponseDto
    {
        $tracklist = $this->findAndValidateTracklist(
            tracklistId: $tracklistId,
            user: $user,
            tracklistRepository: $this->tracklistRepository
        );

        return $this->tracklistResponse($tracklist, $user);
    }

    /**
     * Creates a new tracklist for an existing user.
     * Returns the complete tracklist details after persistence.
     * @param CreateTracklistDto $dto
     * @param User $user
     * @return TracklistResponseDto
     * @throws Throwable
     */
    public function createTracklist(
        CreateTracklistDto $dto,
        User $user
    ): TracklistResponseDto
    {
        $media = $this->entityManager
            ->getRepository(Media::class)
            ->find($dto->mediaId);
        if (!$media || ($user->isSfwMode() && $media->isAdult()))
        {
            throw new NotFoundHttpException(message: 'Media not found');
        }

        $tracklist = (new Tracklist())
            ->setTracklistName($dto->tracklistName)
            ->setUser($user)
            ->setStatus($dto->tracklistStatus)
            ->setMedia($media)
            ->setIsRewatching($dto->isRewatching)
            ->setRating($dto->rating)
            ->setComment($dto->comment)
            ->setLanguage($dto->language)
            ->setSubtitle($dto->subtitle)
            ->setCustomPosterPath($dto->customPosterPath);

        $startDate = $dto->startDate
            ? DateTimeImmutable::createFromFormat('Y-m-d H:i:s', $dto->startDate)
            : null;
        $tracklist->setStartDate($startDate ?: null);

        $finishDate = $dto->finishDate
            ? DateTimeImmutable::createFromFormat('Y-m-d H:i:s', $dto->finishDate)
            : null;
        $tracklist->setFinishDate($finishDate ?: null);

        $customAirDate = $dto->customAirDate
            ? DateTimeImmutable::createFromFormat('Y-m-d', $dto->customAirDate)
            : null;
        $tracklist->setCustomAirDate($customAirDate ?: null);

        if ($dto->mediaType === 'tv')
        {
            $season = $this->seasonRepository->find($dto->seasonId);
            if (!$season instanceof Season || $season->getTmdbMissingSince() !== null)
            {
                throw new NotFoundHttpException(message: 'Season not found');
            }
            if ($season->getMedia()->getId() !== $media->getId())
            {
                throw new ConflictHttpException(message: 'Provided season_id does not belong to the media_id.');
            }

            $tracklistSeason = (new TracklistSeason())
                ->setSeason($season)
                ->setTracklist($tracklist)
                ->setStartEpisodeNumber($dto->startEpisodeNumber)
                ->setEndEpisodeNumber($dto->endEpisodeNumber)
                ->setCustomSeasonNumber($dto->customSeasonNumber)
                ->setCustomPartNumber($dto->customPartNumber);

            $this->entityManager->persist($tracklistSeason);
            $tracklist->setTracklistSeason($tracklistSeason);
        }

        $this->entityManager->persist($tracklist);
        $this->watchActivitySynchronizer->flush(tracklist: $tracklist);

        return $this->tracklistResponse($tracklist, $user);
    }

    /**
     * @param int $tracklistId
     * @param UpdateTracklistDto $dto
     * @param User $user
     * @param array<string, mixed> $requestData
     * @return TracklistResponseDto
     * @throws Throwable
     */
    public function updateTracklist(
        int $tracklistId,
        UpdateTracklistDto $dto,
        User $user,
        array $requestData
    ): TracklistResponseDto
    {
        $tracklist = $this->findAndValidateTracklist(
            tracklistId: $tracklistId,
            user: $user,
            tracklistRepository: $this->tracklistRepository
        );

        if (array_key_exists('tracklist_name', $requestData)
            && $dto->tracklistName !== null
            && trim($dto->tracklistName) !== ''
        )
        {
            $tracklist->setTracklistName($dto->tracklistName);
        }

        if (array_key_exists('tracklist_status', $requestData)
            && $dto->tracklistStatus !== null
        )
        {
            $tracklist->setStatus($dto->tracklistStatus);
        }

        if (array_key_exists('is_rewatching', $requestData)
            && $dto->isRewatching !== null
        )
        {
            $tracklist->setIsRewatching($dto->isRewatching);
        }

        if (array_key_exists('tracklist_rating', $requestData))
        {
            $tracklist->setRating($dto->rating);
        }

        if (array_key_exists('tracklist_start_date', $requestData))
        {
            $startDate = $dto->startDate
                ? DateTimeImmutable::createFromFormat('Y-m-d H:i:s', $dto->startDate)
                : null;
            $tracklist->setStartDate($startDate);
        }

        if (array_key_exists('tracklist_finish_date', $requestData))
        {
            $finishDate = $dto->finishDate
                ? DateTimeImmutable::createFromFormat('Y-m-d H:i:s', $dto->finishDate)
                : null;
            $tracklist->setFinishDate($finishDate);
        }

        if (array_key_exists('comment', $requestData))
        {
            $tracklist->setComment($dto->comment);
        }

        if (array_key_exists('custom_air_date', $requestData))
        {
            $customAirDate = $dto->customAirDate
                ? DateTimeImmutable::createFromFormat('Y-m-d', $dto->customAirDate)
                : null;
            $tracklist->setCustomAirDate($customAirDate);
        }

        if (array_key_exists('language', $requestData))
        {
            $tracklist->setLanguage($dto->language);
        }

        if (array_key_exists('subtitle', $requestData))
        {
            $tracklist->setSubtitle($dto->subtitle);
        }

        if (array_key_exists('custom_poster_path', $requestData))
        {
            $tracklist->setCustomPosterPath($dto->customPosterPath);
        }

        $tracklistSeason = $tracklist->getTracklistSeason();
        if ($tracklistSeason instanceof TracklistSeason)
        {
            $this->setTracklistSeasonProperties(
                tracklistSeason: $tracklistSeason,
                requestData: $requestData,
                dto: $dto
            );
        }

        $this->watchActivitySynchronizer->flush(tracklist: $tracklist);
        return $this->tracklistResponse($tracklist, $user);
    }

    /**
     * @param int $tracklistId
     * @param User $user
     * @return void
     */
    public function deleteTracklist(
        int $tracklistId,
        User $user
    ): void
    {
        $tracklist = $this->findAndValidateTracklist(
            tracklistId: $tracklistId,
            user: $user,
            tracklistRepository: $this->tracklistRepository
        );

        $this->entityManager->wrapInTransaction(function () use ($tracklist): void {
            $this->tagCounters->decrementForTracklistDeletion($tracklist);
            $this->entityManager->remove($tracklist);
        });
    }

    /**
     * @param TracklistSeason $tracklistSeason
     * @param array<string, mixed> $requestData
     * @param UpdateTracklistDto $dto
     * @return void
     */
    private function setTracklistSeasonProperties(
        TracklistSeason $tracklistSeason,
        array $requestData,
        UpdateTracklistDto $dto
    ): void
    {
        if (array_key_exists('start_episode_number', $requestData))
        {
            $tracklistSeason->setStartEpisodeNumber($dto->startEpisodeNumber);
        }

        if (array_key_exists('end_episode_number', $requestData))
        {
            $tracklistSeason->setEndEpisodeNumber($dto->endEpisodeNumber);
        }

        if (array_key_exists('custom_season_number', $requestData))
        {
            $tracklistSeason->setCustomSeasonNumber($dto->customSeasonNumber);
        }

        if (array_key_exists('custom_part_number', $requestData))
        {
            $tracklistSeason->setCustomPartNumber($dto->customPartNumber);
        }
    }

    /**
     * @param User $user
     * @param string $query
     * @param int $page
     * @return TracklistSearchPaginatedResponseDto
     */
    public function searchTracklists(
        User $user,
        string $query,
        int $page = 1
    ): TracklistSearchPaginatedResponseDto
    {
        $limit = 20;
        $paginatedData = $this->tracklistRepository->searchByUserAndQuery(
            user: $user,
            query: $query,
            page: $page,
            limit: $limit
        );

        $results = array_map(function (Tracklist $tracklist) {
            return TracklistSearchResponseDto::fromEntity($tracklist);
        }, $paginatedData['results']);

        $totalResults = $paginatedData['total'];
        $totalPages = (int) ceil($totalResults / $limit);

        return new TracklistSearchPaginatedResponseDto(
            results: $results,
            page: $page,
            totalResults: $totalResults,
            totalPages: $totalPages
        );
    }
}
