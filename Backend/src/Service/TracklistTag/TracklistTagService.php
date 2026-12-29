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

namespace App\Service\TracklistTag;

use App\Entity\Tracklist;
use App\Entity\TracklistTag;
use App\Entity\User;
use App\Model\Request\Activity\WatchActivitiesRequestDto;
use App\Model\Request\TracklistTag\CreateTracklistTagRequestDto;
use App\Model\Request\TracklistTag\UpdateTracklistTagRequestDto;
use App\Model\Response\Activity\WatchActivitiesResponseDto;
use App\Model\Response\TracklistTag\TracklistTagLightResponseDto;
use App\Model\Response\TracklistTag\TracklistTagOverviewResponseDto;
use App\Model\Response\TracklistTag\TracklistTagResponseDto;
use App\Model\Response\TracklistTag\TracklistTracklistTagResponseDto;
use App\Repository\TracklistRepository;
use App\Repository\TracklistTagRepository;
use App\Service\Activity\WatchActivityService;
use App\Enum\Feature\TagFeature;
use App\Enum\Feature\TracklistFeature;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use App\Service\Feature\FeatureAccessService;
use App\Service\Traits\EntityValidationTrait;
use DateTimeImmutable;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\String\Slugger\SluggerInterface;

readonly class TracklistTagService
{
    use EntityValidationTrait;

    public function __construct(
        private TracklistTagRepository $tracklistTagRepository,
        private SluggerInterface       $slugger,
        private EntityManagerInterface $entityManager,
        private TracklistRepository    $tracklistRepository,
        private WatchActivityService   $activityService,
        private TracklistTagCounterService $counters,
        private TracklistTagStatisticsService $statistics,
        private FeatureAccessService $access,
    ){}

    /** @return TracklistTracklistTagResponseDto[] */
    private function linkedTracklists(TracklistTag $tag): array
    {
        $lists = $tag->getTracklists();
        if ($tag->getUser()?->isSfwMode()) {
            $lists = $lists->filter(static fn(Tracklist $list) => !$list->getMedia()->isAdult());
        }
        return array_map(TracklistTracklistTagResponseDto::fromEntity(...), $lists->getValues());
    }

    /** @param TracklistTracklistTagResponseDto[]|null $tracklists */
    private function tagResponse(TracklistTag $tag, ?array $tracklists = null, ?bool $showStatistics = null): TracklistTagResponseDto
    {
        $tracklists ??= $this->access->allows((int) $tag->getUser()?->getId(), TracklistFeature::READ->value)
            ? $this->linkedTracklists($tag) : [];
        $showStatistics ??= $this->access->allows((int) $tag->getUser()?->getId(), TagFeature::STATISTICS->value);
        return TracklistTagResponseDto::fromEntity($tag, $tracklists,
            $showStatistics ? $this->statistics->summarize($tracklists) : null);
    }

    public function getActivities(User $user, int $tagId, WatchActivitiesRequestDto $request): WatchActivitiesResponseDto
    {
        $tag = $this->findAndValidateTracklistTag($user, $tagId, $this->tracklistTagRepository);

        return $this->activityService->getActivities($user, $request, $tag);
    }

    /**
     * @param User $user
     * @param int $id
     * @return TracklistTagLightResponseDto
     */
    public function getTracklistTag(User $user, int $id): TracklistTagLightResponseDto
    {
        $tag = $this->tracklistTagRepository->findLightTagByIdAndUser(
            user:$user,
            id: $id
        );

        if (!$tag instanceof TracklistTag)
        {
            throw new NotFoundHttpException(message: 'Tag not found or access denied.');
        }

        return TracklistTagLightResponseDto::fromEntity($tag, $this->counters->visibleCounts($user));
    }

    public function getTagOverview(User $user): TracklistTagOverviewResponseDto
    {
        return new TracklistTagOverviewResponseDto($this->getAllTracklistTags($user));
    }

    /**
     * @param User $user
     * @return TracklistTagLightResponseDto[]
     */
    public function getAllTracklistTags(User $user): array
    {
        $tags = $this->tracklistTagRepository->findAllLightTagsByUser(user: $user);

        $counts = $this->counters->visibleCounts($user);
        return array_map(static fn(TracklistTag $tag) => TracklistTagLightResponseDto::fromEntity($tag, $counts), $tags);
    }

    /**
     * @param User $user
     * @param int $id
     * @return TracklistTagResponseDto
     */
    public function getTracklistTagWithTracklists(
        User $user,
        int $id
    ): TracklistTagResponseDto
    {
        $tag = $this->tracklistTagRepository->findTagWithTracklistsByIdAndUser(
            user:$user,
            id: $id
        );

        if (!$tag instanceof TracklistTag)
        {
            throw new NotFoundHttpException(message: 'Tag not found or access denied.');
        }

        if (!$this->access->allows((int) $user->getId(), TracklistFeature::READ->value)) {
            return $this->tagResponse($tag, [], false);
        }
        $tracklists = $tag->getTracklists();
        if ($user->isSfwMode()) {
            $tracklists = $tracklists->filter(static fn(Tracklist $list) => !$list->getMedia()->isAdult());
        }
        $tracklistDtos = [];

        if (!$tracklists->isEmpty())
        {
            $counts = $this->counters->visibleCounts($user);
            $tracklistIds = $tracklists->map(fn(Tracklist $t) => $t->getId())->toArray();

            $watchedEpisodesCountMap = $this->tracklistRepository->findWatchedEpisodesCountForTracklists($tracklistIds);

            foreach ($tracklists as $tracklist)
            {
                $count = $watchedEpisodesCountMap[$tracklist->getId()] ?? 0;
                $tracklistDtos[] = TracklistTracklistTagResponseDto::fromEntity($tracklist, $count, includeTags: true, visibleCounts: $counts);
            }
        }

        return $this->tagResponse($tag, $tracklistDtos);
    }

    /**
     * @param User $user
     * @return TracklistTagResponseDto[]
     */
    public function getAllTracklistTagsWithTracklists(User $user): array
    {
        $tags = $this->tracklistTagRepository->findAllTagsWithTracklistsByUser($user);

        $showTracklists = $this->access->allows((int) $user->getId(), TracklistFeature::READ->value);
        $showStatistics = $this->access->allows((int) $user->getId(), TagFeature::STATISTICS->value);
        return array_map(
            fn(TracklistTag $tag) => $this->tagResponse($tag, $showTracklists ? $this->linkedTracklists($tag) : [], $showStatistics),
            $tags
        );
    }

    /**
     * @param User $user
     * @param CreateTracklistTagRequestDto $dto
     * @return TracklistTagResponseDto
     */
    public function createTracklistTag(
        User $user,
        CreateTracklistTagRequestDto $dto
    ):TracklistTagResponseDto
    {
        if ($dto->tracklistId !== null && !$this->access->allows((int) $user->getId(), TagFeature::ASSIGN->value)) {
            throw new AccessDeniedHttpException();
        }
        $slug = $this->slugify($dto->tagName);

        $existingTag = $this->tracklistTagRepository->findOneBy([
            'slug' => $slug,
            'user' => $user,
            'tracklistTagType' => $dto->tracklistTagType,
        ]);

        if ($existingTag instanceof TracklistTag)
        {
            throw new ConflictHttpException('Tag already exists for this category.');
        }

        $tracklistTag = (new TracklistTag())
            ->setTagName($dto->tagName)
            ->setTracklistTagType($dto->tracklistTagType)
            ->setUser($user)
            ->setColor($dto->color)
            ->setDescription($dto->description)
            ->setIsSpoiler($dto->isSpoiler)
            ->setIsAdult($dto->isAdult)
            ->setSlug($slug);

        if ($dto->tracklistId !== null)
        {
            $tracklist = $this->tracklistRepository->findOneBy([
                'id' => $dto->tracklistId,
                'user' => $user
            ]);

            if ($tracklist instanceof Tracklist)
            {
                $this->counters->createLinkedTag($tracklistTag, $tracklist);
                return $this->tagResponse($tracklistTag);
            }
        }

        $this->entityManager->persist($tracklistTag);
        $this->entityManager->flush();

        return $this->tagResponse($tracklistTag);
    }

    /**
     * @param int $id
     * @param User $user
     * @param UpdateTracklistTagRequestDto $dto
     * @param array<string,mixed> $requestData
     * @return TracklistTagResponseDto
     */
    public function updateTracklistTag(
        int $id,
        User $user,
        UpdateTracklistTagRequestDto $dto,
        array $requestData
    ): TracklistTagResponseDto
    {
        $tag = $this->findAndValidateTracklistTag(
            user: $user,
            id: $id,
            tracklistTagRepository: $this->tracklistTagRepository
        );

        $newTagName = (array_key_exists('tag_name', $requestData)
            && $dto->tagName !== null
            && trim($dto->tagName) !== ''
        )
            ? $dto->tagName
            : $tag->getTagName();

        $newType = (array_key_exists('tracklist_tag_type', $requestData)
            && $dto->tracklistTagType !== null
        )
            ? $dto->tracklistTagType
            : $tag->getTracklistTagType();

        $newSlug = $this->slugify($newTagName);

        $identityChanged = $newSlug !== $tag->getSlug() || $newType !== $tag->getTracklistTagType();

        if ($identityChanged)
        {
            $existingTag = $this->tracklistTagRepository->findOneBy([
                'slug' => $newSlug,
                'user' => $user,
                'tracklistTagType' => $newType
            ]);

            if ($existingTag instanceof TracklistTag)
            {
                throw new ConflictHttpException('A tag with this name already exists in this category.');
            }

            $tag->setTagName($newTagName)
                ->setSlug($newSlug)
                ->setTracklistTagType($newType);
        }

        if (array_key_exists('color', $requestData))
        {
            $tag->setColor($dto->color);
        }

        if (array_key_exists('description', $requestData))
        {
            $tag->setDescription($dto->description);
        }

        if (array_key_exists('is_spoiler', $requestData)
            && $dto->isSpoiler !== null
        )
        {
            $tag->setIsSpoiler($dto->isSpoiler);
        }

        if (array_key_exists('is_adult', $requestData)
            && $dto->isAdult !== null
        )
        {
            $tag->setIsAdult($dto->isAdult);
        }

        $tag->setUpdatedAt(new DateTimeImmutable());
        $this->entityManager->flush();
        return $this->tagResponse($tag);
    }

    /**
     * @param int $id
     * @param User $user
     * @return void
     */
    public function deleteTracklistTag(
        int $id,
        User $user
    ): void
    {
        $tag = $this->findAndValidateTracklistTag(
            user: $user,
            id: $id,
            tracklistTagRepository: $this->tracklistTagRepository
        );

        $this->entityManager->remove($tag);
        $this->entityManager->flush();
    }

    /**
     * @param string $tagName
     * @return string
     */
    private function slugify(string $tagName): string
    {
        return $this->slugger->slug($tagName)->lower()->toString();
    }
}