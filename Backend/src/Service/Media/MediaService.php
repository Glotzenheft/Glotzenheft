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

namespace App\Service\Media;

use App\Entity\Media;
use App\Entity\User;
use App\Entity\TMDBGenre;
use App\Enum\MediaType;
use App\Message\Media\ArchiveConfirmedEpisode;
use App\Message\Media\ArchiveConfirmedSeason;
use App\Message\Media\VerifyMissingTmdbItem;
use App\Model\Request\Media\MediaIdDto;
use App\Repository\MediaRepository;
use App\Service\TMDB\TVSeries\TVSeriesSeasonService;
use App\Service\Traits\UpdateHelperTrait;
use App\TmdbApi\Api\MoviesApi;
use App\TmdbApi\Api\TVApi;
use App\TmdbApi\ApiException;
use App\TmdbApi\Model\MovieDetails200Response;
use App\TmdbApi\Model\TvSeriesDetails200Response;
use DateTime;
use DateTimeImmutable;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\Messenger\MessageBusInterface;

readonly class MediaService
{
    use UpdateHelperTrait;

    public function __construct(
        private EntityManagerInterface $entityManager,
        private TVSeriesSeasonService $seasonService,
        private MediaRepository $mediaRepository,
        private TVApi $tvApi,
        private MoviesApi $moviesApi,
        private MessageBusInterface $messageBus,
    ){}

    public function visibleMediaId(MediaIdDto $params, User $user): int
    {
        $media = $this->findOrCreateMedia($params);
        if ($user->isSfwMode() && $media->isAdult()) {
            throw new NotFoundHttpException('Media not found.');
        }

        return $media->getId();
    }

    /**
     * @param MediaIdDto $params
     * @return Media
     * @throws ApiException
     */
    public function findOrCreateMedia(MediaIdDto $params): Media
    {
        $mediaType = MediaType::tryFrom($params->mediaType);
        $media = $this->mediaRepository->findOneBy([
            'tmdbID' => $params->tmdbId,
            'type' => $mediaType->value,
        ]);

        if ($media instanceof Media)
        {
            return $media;
        }

        return match ($mediaType)
        {
            MediaType::Movie => $this->createMovieFromTmdb($params->tmdbId, $params->language),
            MediaType::TV => $this->updateTvSeriesFromTmdb(
                (new Media())->setTmdbID($params->tmdbId),
                $params->language
            ),
        };
    }

    /**
     * Updates a given movie entity with the latest data from TMDB.
     *
     * @param Media $media The entity to update.
     * @param string $language
     * @return Media The updated entity.
     * @throws ApiException
     */
    public function updateMovieFromTmdb(
        Media $media,
        string $language
    ): Media
    {
        $response = $this->moviesApi->movieDetails(
            movie_id: $media->getTmdbID(),
            append_to_response: 'external_ids',
            language: $language,
        );

        $isChanged = $this->populateMediaFromTmdbData(
            media: $media,
            tmdbData: $response,
            type: MediaType::Movie
        );

        if ($isChanged) $this->entityManager->persist($media);

        return $media;
    }

    /**
     * Updates a given TV series entity with the latest data from TMDB.
     *
     * @param Media $media The entity to update.
     * @param string $language
     * @return Media The updated entity.
     * @throws ApiException
     */
    public function updateTvSeriesFromTmdb(
        Media $media,
        string $language
    ): Media
    {
        return $this->mediaRepository->withTvSeriesSyncLock($media->getTmdbID(), function () use ($media, $language): Media {
            if ($media->getId() === null) {
                $existing = $this->mediaRepository->findOneBy(['tmdbID' => $media->getTmdbID(), 'type' => MediaType::TV]);
                if ($existing !== null) {
                    return $existing;
                }
            } else {
                // A previous request may have populated the already-loaded Doctrine collections.
                $media = $this->mediaRepository->findMediaWithSeasonsAndEpisodesById($media->getId(), refresh: true)
                    ?? throw new NotFoundHttpException('Media not found.');
                if (!$media->needsTmdbRefresh()) {
                    return $media;
                }
            }

            $messages = $this->syncTvSeries($media, $language);
            $media->setUpdatedAt(new DateTimeImmutable());
            // The async Doctrine transport uses this connection: marks and messages commit together.
            $this->entityManager->wrapInTransaction(function () use ($messages): void {
                foreach ($messages as $message) {
                    $this->messageBus->dispatch($message);
                }
            });

            return $media;
        });
    }

    /** @return list<VerifyMissingTmdbItem|ArchiveConfirmedEpisode|ArchiveConfirmedSeason> */
    private function syncTvSeries(Media $media, string $language): array
    {
        $tvDetails = $this->tvApi->tvSeriesDetails(
            series_id: $media->getTmdbID(),
            append_to_response: 'external_ids',
            language: $language,
        );

        if ($tvDetails->getId() !== $media->getTmdbID()) {
            throw new ApiException('Unexpected series ID in TMDB response.');
        }
        $seasons = $tvDetails->getSeasons();
        if ($seasons === null && $media->getId() !== null) {
            return [];
        }

        $isChanged = $this->populateMediaFromTmdbData(
            media: $media,
            tmdbData: $tvDetails,
            type: MediaType::TV
        );

        if ($isChanged) $this->entityManager->persist($media);

        if ($seasons !== null)
        {
            return $this->seasonService->syncSeasons($media, $seasons, $language);
        }
        return [];
    }

    /**
     * @param int $tmdbId
     * @param string $language
     * @return Media|null
     * @throws ApiException
     */
    private function createMovieFromTmdb(
        int $tmdbId,
        string $language
    ): ?Media
    {
        $media = (new Media())->setTmdbID($tmdbId);
        $this->updateMovieFromTmdb(
            media: $media,
            language: $language
        );
        $this->entityManager->flush();

        return $media;
    }

    /**
     * @param Media $media
     * @param MovieDetails200Response|TvSeriesDetails200Response $tmdbData
     * @param MediaType $type
     * @return bool
     */
    private function populateMediaFromTmdbData(
        Media $media,
        MovieDetails200Response|TvSeriesDetails200Response $tmdbData,
        MediaType $type
    ): bool
    {
        $isChanged = !$media->getId();

        $name = ($type === MediaType::Movie)
            ? $tmdbData->getTitle()
            : $tmdbData->getName();

        $originalName = ($type === MediaType::Movie)
            ? $tmdbData->getOriginalTitle()
            : $tmdbData->getOriginalName();

        $firstAirDateStr = ($type === MediaType::Movie)
            ? $tmdbData->getReleaseDate()
            : $tmdbData->getFirstAirDate();

        $numberOfEpisodes = ($type === MediaType::Movie)
            ? null
            : $tmdbData->getNumberOfEpisodes();

        $numberOfSeasons = ($type === MediaType::Movie)
            ? null
            : $tmdbData->getNumberOfSeasons();

        $budget = ($type === MediaType::Movie)
            ? (string) $tmdbData->getBudget()
            : '0';

        $revenue = ($type === MediaType::Movie)
            ? (string) $tmdbData->getRevenue()
            : '0';

        $this->setPropertyIfChanged(
            isChanged: $isChanged,
            setter: fn($v) => $media->setName($v),
            currentValue: $media->getName(),
            newValue: $name
        );

        $this->setPropertyIfChanged(
            isChanged: $isChanged,
            setter: fn($v) => $media->setOriginalName($v),
            currentValue: $media->getOriginalName(),
            newValue: $originalName
        );

        $this->setPropertyIfChanged(
            isChanged: $isChanged,
            setter: fn($v) => $media->setDescription($v),
            currentValue: $media->getDescription(),
            newValue: $tmdbData->getOverview() ?? ''
        );

        $this->setPropertyIfChanged(
            isChanged: $isChanged,
            setter: fn($v) => $media->setPosterPath($v),
            currentValue: $media->getPosterPath(),
            newValue: $tmdbData->getPosterPath()
        );

        $this->setPropertyIfChanged(
            isChanged: $isChanged,
            setter: fn($v) => $media->setBackdropPath($v),
            currentValue: $media->getBackdropPath(),
            newValue: $tmdbData->getBackdropPath()
        );

        $this->setPropertyIfChanged(
            isChanged: $isChanged,
            setter: fn($v) => $media->setImdbID($v),
            currentValue: $media->getImdbID(),
            newValue: $tmdbData->getExternalIds()->getImdbId()
        );

        $this->setPropertyIfChanged(
            isChanged: $isChanged,
            setter: fn($v) => $media->setRuntime($v),
            currentValue: $media->getRuntime(),
            newValue: ($tmdbData instanceof MovieDetails200Response)
                ? $tmdbData->getRuntime()
                : null
        );

        $this->setPropertyIfChanged(
            isChanged: $isChanged,
            setter: fn($v) => $media->setFirstAirDate($v),
            currentValue: $media->getFirstAirDate(),
            newValue: !empty($firstAirDateStr)
                ? DateTime::createFromFormat('!Y-m-d', $firstAirDateStr)
                : null
        );

        $this->setPropertyIfChanged(
            isChanged: $isChanged,
            setter: fn($v) => $media->setAdult($v),
            currentValue: $media->isAdult(),
            newValue: $tmdbData->getAdult() ?? false
        );

        $this->setPropertyIfChanged(
            isChanged: $isChanged,
            setter: fn($v) => $media->setNumberOfEpisodes($v),
            currentValue: $media->getNumberOfEpisodes(),
            newValue: $numberOfEpisodes
        );

        $this->setPropertyIfChanged(
            isChanged: $isChanged,
            setter: fn($v) => $media->setNumberOfSeasons($v),
            currentValue: $media->getNumberOfSeasons(),
            newValue: $numberOfSeasons
        );

        $this->setPropertyIfChanged(
            isChanged: $isChanged,
            setter: fn($v) => $media->setOriginalLanguage($v),
            currentValue: $media->getOriginalLanguage(),
            newValue: $tmdbData->getOriginalLanguage() ?? null
        );

        $this->setPropertyIfChanged(
            isChanged: $isChanged,
            setter: fn($v) => $media->setPopularity($v),
            currentValue: $media->getPopularity(),
            newValue: $tmdbData->getPopularity() ?? 0.0
        );

        $this->setPropertyIfChanged(
            isChanged: $isChanged,
            setter: fn($v) => $media->setStatus($v),
            currentValue: $media->getStatus(),
            newValue: $tmdbData->getStatus()
        );

        $this->setPropertyIfChanged(
            isChanged: $isChanged,
            setter: fn($v) => $media->setVoteAverage($v),
            currentValue: $media->getVoteAverage(),
            newValue: $tmdbData->getVoteAverage() ?? 0.0
        );

        $this->setPropertyIfChanged(
            isChanged: $isChanged,
            setter: fn($v) => $media->setVoteCount($v),
            currentValue: $media->getVoteCount(),
            newValue: $tmdbData->getVoteCount() ?? 0.0
        );

        $this->setPropertyIfChanged(
            isChanged: $isChanged,
            setter: fn($v) => $media->setHomepage($v),
            currentValue: $media->getHomepage(),
            newValue: $tmdbData->getHomepage()
        );

        $this->setPropertyIfChanged(
            isChanged: $isChanged,
            setter: fn($v) => $media->setTvdbId($v),
            currentValue: $media->getTvdbId(),
            newValue: $tmdbData->getExternalIds()?->getTvdbId()
        );

        $this->setPropertyIfChanged(
            isChanged: $isChanged,
            setter: fn($v) => $media->setWikidataId($v),
            currentValue: $media->getWikidataId(),
            newValue: $tmdbData->getExternalIds()?->getWikidataId()
        );

        $this->setPropertyIfChanged(
            isChanged: $isChanged,
            setter: fn($v) => $media->setFacebookId($v),
            currentValue: $media->getFacebookId(),
            newValue: $tmdbData->getExternalIds()?->getFacebookId()
        );

        $this->setPropertyIfChanged(
            isChanged: $isChanged,
            setter: fn($v) => $media->setInstagramId($v),
            currentValue: $media->getInstagramId(),
            newValue: $tmdbData->getExternalIds()?->getInstagramId()
        );

        $this->setPropertyIfChanged(
            isChanged: $isChanged,
            setter: fn($v) => $media->setTwitterId($v),
            currentValue: $media->getTwitterId(),
            newValue: $tmdbData->getExternalIds()?->getTwitterId()
        );

        $this->setPropertyIfChanged(
            isChanged: $isChanged,
            setter: fn($v) => $media->setTagline($v),
            currentValue: $media->getTagline(),
            newValue: $tmdbData->getTagline()
        );

        $this->setPropertyIfChanged(
            isChanged: $isChanged,
            setter: fn($v) => $media->setBudget($v),
            currentValue: $media->getBudget(),
            newValue: $budget
        );

        $this->setPropertyIfChanged(
            isChanged: $isChanged,
            setter: fn($v) => $media->setRevenue($v),
            currentValue: $media->getRevenue(),
            newValue: $revenue
        );

        $currentGenreIds = $media->getTmdbGenres()
            ->map(fn(TMDBGenre $g) => $g->getTmdbGenreID())
            ->toArray();
        $newGenreIds = array_map(
            callback: fn($g) => $g->getId(),
            array: $tmdbData->getGenres() ?? []
        );
        sort($currentGenreIds);
        sort($newGenreIds);

        if ($currentGenreIds !== $newGenreIds)
        {
            $isChanged = true;
            $media->getTmdbGenres()->clear();
            $allGenres = $this->entityManager->getRepository(TMDBGenre::class)->findAll();
            $genreMap = [];
            foreach ($allGenres as $g)
            {
                $genreMap[$g->getTmdbGenreID()] = $g;
            }

            foreach ($tmdbData->getGenres() ?? [] as $genreData)
            {
                if (isset($genreMap[$genreData->getId()]))
                {
                    $media->addTmdbGenre($genreMap[$genreData->getId()]);
                }
            }
        }

        if ($isChanged)
        {
            if (!$media->getId())
            {
                $media->setType($type)->setTmdbID($tmdbData->getId());
            }
            $media->setUpdatedAt(new DateTimeImmutable());
        }

        return $isChanged;
    }
}