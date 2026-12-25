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

namespace App\Service\TMDB\TVSeries;

use App\Entity\Episode;
use App\Entity\Media;
use App\Entity\Season;
use App\Entity\User;
use App\Enum\MediaType;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use App\Message\Media\ArchiveConfirmedEpisode;
use App\Message\Media\ArchiveConfirmedSeason;
use App\Message\Media\VerifyMissingTmdbItem;
use App\Model\Request\TV\TVSeasonDetailDto;
use App\Service\Traits\UpdateHelperTrait;
use App\TmdbApi\Api\TVApi;
use App\TmdbApi\ApiException;
use App\TmdbApi\Model\TvSeasonDetails200Response;
use App\TmdbApi\Model\TvSeriesDetails200ResponseSeasonsInner;
use DateTime;
use DateTimeImmutable;
use Doctrine\ORM\EntityManagerInterface;
use Psr\Log\LoggerInterface;

readonly class TVSeriesSeasonService
{
    use UpdateHelperTrait;

    public function __construct(
        private EntityManagerInterface $entityManager,
        private TVApi                  $tvApi,
        private LoggerInterface        $logger
    ){}

    /**
     * @param TVSeasonDetailDto $dto
     * @return TvSeasonDetails200Response
     * @throws ApiException
     */
    public function getSeasonDetails(TVSeasonDetailDto $dto, User $user): TvSeasonDetails200Response
    {
        if ($user->isSfwMode()) {
            $series = $this->entityManager->getRepository(Media::class)->findOneBy([
                'type' => MediaType::TV, 'tmdbID' => $dto->tmdbId,
            ]);
            $adult = $series?->isAdult() ?? $this->tvApi->tvSeriesDetails($dto->tmdbId)->getAdult();
            if ($adult !== false) {
                throw new NotFoundHttpException('Media not found.');
            }
        }

        return $this->tvApi->tvSeasonDetails(
            series_id: $dto->tmdbId,
            season_number: $dto->seasonNumber,
            append_to_response: $dto->appendToResponse,
            language: $dto->language,
        );
    }

    /**
     * @param TvSeriesDetails200ResponseSeasonsInner[] $seasons
     * @return list<VerifyMissingTmdbItem|ArchiveConfirmedEpisode|ArchiveConfirmedSeason>
     */
    public function syncSeasons(Media $media, array $seasons, string $language): array
    {
        $episodesById = [];
        foreach ($media->getSeasons() as $existingSeason) {
            foreach ($existingSeason->getEpisodes() as $episode) {
                $episodesById[$episode->getTmdbEpisodeID()] = $episode;
            }
        }

        $summariesById = [];
        $regularSeasonCount = 0;
        foreach ($seasons as $summary) {
            if (!$summary instanceof TvSeriesDetails200ResponseSeasonsInner || $summary->getId() <= 0
                || $summary->getSeasonNumber() === null || isset($summariesById[$summary->getId()])) {
                return [];
            }
            $summariesById[$summary->getId()] = $summary;
            if ($summary->getSeasonNumber() > 0) {
                ++$regularSeasonCount;
            }
        }
        // TMDB excludes season zero (specials) from number_of_seasons.
        if ($regularSeasonCount < $media->getNumberOfSeasons()) {
            return [];
        }

        $seenEpisodeIds = [];
        $completeSeasons = [];
        foreach ($summariesById as $id => $summary) {
            $seen = $this->syncSeason($media, $summary, $language, $episodesById);
            if ($seen !== null) {
                $completeSeasons[$id] = true;
                $seenEpisodeIds += $seen;
            }
        }

        $messages = [];
        foreach ($media->getSeasons() as $season) {
            $id = $season->getTmdbSeasonID();
            $season->recordTmdbPresence(isset($summariesById[$id]));
            if (($token = $season->requestTmdbVerification()) !== null) {
                $messages[] = new VerifyMissingTmdbItem($season->getId(), isEpisode: false, token: $token);
            }
            if (($archive = ArchiveConfirmedSeason::forSeason($season)) !== null) {
                $messages[] = $archive;
            }
            $visibleEpisodes = 0;
            foreach ($season->getEpisodes() as $episode) {
                // A moved episode keeps its original owner until the archive workflow is implemented.
                $seen = isset($seenEpisodeIds[$episode->getTmdbEpisodeID()]);
                if ($seen || isset($completeSeasons[$id])) {
                    $episode->recordTmdbPresence($seen);
                }
                if (($token = $episode->requestTmdbVerification()) !== null) {
                    $messages[] = new VerifyMissingTmdbItem($episode->getId(), isEpisode: true, token: $token);
                }
                if (isset($completeSeasons[$id]) && ($archive = ArchiveConfirmedEpisode::forEpisode($episode)) !== null) {
                    $messages[] = $archive;
                }
                if ($episode->getTmdbMissingSince() === null) {
                    ++$visibleEpisodes;
                }
            }
            if (isset($completeSeasons[$id])) {
                $season->setEpisodeCount($visibleEpisodes);
            }
        }

        return $messages;
    }

    /**
     * @param array<int, Episode> $episodesById
     * @return array<int, true>|null Observed IDs, or null if the list could not be verified.
     */
    private function syncSeason(Media $media, TvSeriesDetails200ResponseSeasonsInner $summary, string $language, array &$episodesById): ?array
    {
        try
        {
            // TMDB API-Call
            $response = $this->tvApi->tvSeasonDetails(
                series_id: $media->getTmdbID(),
                season_number: $summary->getSeasonNumber(),
                language: $language
            );

            if ($response->getId() !== $summary->getId() || $response->getEpisodes() === null) {
                return null;
            }
            $incomingEpisodes = [];
            foreach ($response->getEpisodes() as $episodeData) {
                $id = $episodeData?->getId();
                if ($id === null || $id <= 0) {
                    return null;
                }
                $incomingEpisodes[$id] = $episodeData;
            }
            if (count($incomingEpisodes) < $summary->getEpisodeCount()) {
                return null;
            }
            $seenIds = array_fill_keys(array_keys($incomingEpisodes), true);

            $season = null;
            foreach ($media->getSeasons() as $existingSeason)
            {
                if ($existingSeason->getTmdbSeasonID() === $response->getId())
                {
                    $season = $existingSeason;
                    break;
                }
            }

            $isNewSeason = !$season instanceof Season;
            if ($isNewSeason)
            {
                $season = (new Season())->setTmdbSeasonID($response->getId());
                $media->addSeason($season);
            }

            $isSeasonChanged = $isNewSeason;

            $this->setPropertyIfChanged(
                isChanged: $isSeasonChanged,
                setter: fn($v) => $season->setSeasonNumber($v),
                currentValue: $season->getSeasonNumber(),
                newValue: $response->getSeasonNumber(),
            );

            $this->setPropertyIfChanged(
                isChanged: $isSeasonChanged,
                setter: fn($v) => $season->setName($v),
                currentValue: $season->getName(),
                newValue: $response->getName() ?? '',
            );

            $this->setPropertyIfChanged(
                isChanged: $isSeasonChanged,
                setter: fn($v) => $season->setOverview($v),
                currentValue: $season->getOverview(),
                newValue: $response->getOverview() ?? '',
            );

            $this->setPropertyIfChanged(
                isChanged: $isSeasonChanged,
                setter: fn($v) => $season->setPosterPath($v),
                currentValue: $season->getPosterPath(),
                newValue: $response->getPosterPath()
            );

            // An ID can already be owned by another local series (including legacy duplicate media).
            $unknownIds = array_keys(array_diff_key($incomingEpisodes, $episodesById));
            if ($unknownIds !== []) {
                $storedEpisodes = $this->entityManager->getRepository(Episode::class)->findBy(['tmdbEpisodeID' => $unknownIds]);
                foreach ($storedEpisodes as $episode) {
                    $episodesById[$episode->getTmdbEpisodeID()] = $episode;
                }
            }

            foreach (array_keys($incomingEpisodes) as $id) {
                $originalSeason = isset($episodesById[$id]) ? $episodesById[$id]->getSeason() : null;
                if ($originalSeason !== null && $originalSeason !== $season) {
                    $this->logger->warning('Keeping TMDB episode {id} in season {original}; skipping season {season}.', [
                        'id' => $id,
                        'original' => $originalSeason->getTmdbSeasonID(),
                        'season' => $response->getId(),
                    ]);
                    unset($incomingEpisodes[$id]);
                }
            }

            $this->setPropertyIfChanged(
                isChanged: $isSeasonChanged,
                setter: fn($v) => $season->setAirDate($v),
                currentValue: $season->getAirDate(),
                newValue: $response->getAirDate()
                    ? DateTime::createFromFormat('!Y-m-d', $response->getAirDate())
                    : null
            );

            $this->setPropertyIfChanged(
                isChanged: $isSeasonChanged,
                setter: fn($v) => $season->setVoteAverage($v),
                currentValue: $season->getVoteAverage(),
                newValue: $response->getVoteAverage() ?? 0.0
            );

            if ($isSeasonChanged)
            {
                $season->setUpdatedAt(new DateTimeImmutable());
                $this->entityManager->persist($season);
            }

            foreach ($incomingEpisodes as $id => $episodeData)
            {
                $episode = $episodesById[$id] ?? null;

                $isEpisodeChanged = !$episode instanceof Episode;
                if ($isEpisodeChanged)
                {
                    $episode = new Episode();
                    $season->addEpisode($episode);
                    $episode->setTmdbEpisodeID($id);
                    $episodesById[$id] = $episode;
                }

                $this->setPropertyIfChanged(
                    isChanged: $isEpisodeChanged,
                    setter: fn($v) => $episode->setEpisodeNumber($v),
                    currentValue: $episode->getEpisodeNumber(),
                    newValue: $episodeData->getEpisodeNumber(),
                );

                $this->setPropertyIfChanged(
                    isChanged: $isEpisodeChanged,
                    setter: fn($v) => $episode->setName($v),
                    currentValue: $episode->getName(),
                    newValue: $episodeData->getName() ?? '',
                );

                $this->setPropertyIfChanged(
                    isChanged: $isEpisodeChanged,
                    setter: fn($v) => $episode->setOverview($v),
                    currentValue: $episode->getOverview(),
                    newValue: $episodeData->getOverview() ?? '',
                );

                $this->setPropertyIfChanged(
                    isChanged: $isEpisodeChanged,
                    setter: fn($v) => $episode->setRuntime($v),
                    currentValue: $episode->getRuntime(),
                    newValue: $episodeData->getRuntime()
                );

                $this->setPropertyIfChanged(
                    isChanged: $isEpisodeChanged,
                    setter: fn($v) => $episode->setStillPath($v),
                    currentValue: $episode->getStillPath(),
                    newValue: $episodeData->getStillPath()
                );

                $this->setPropertyIfChanged(
                    isChanged: $isEpisodeChanged,
                    setter: fn($v) => $episode->setAirDate($v),
                    currentValue: $episode->getAirDate(),
                    newValue: $episodeData->getAirDate()
                        ? DateTime::createFromFormat('!Y-m-d', $episodeData->getAirDate())
                        : null
                );

                $this->setPropertyIfChanged(
                    isChanged: $isEpisodeChanged,
                    setter: fn($v) => $episode->setVoteAverage($v),
                    currentValue: $episode->getVoteAverage(),
                    newValue: $episodeData->getVoteAverage() ?? 0.0
                );

                $this->setPropertyIfChanged(
                    isChanged: $isEpisodeChanged,
                    setter: fn($v) => $episode->setVoteCount($v),
                    currentValue: $episode->getVoteCount(),
                    newValue: $episodeData->getVoteCount() ?? 0.0
                );

                if ($isEpisodeChanged)
                {
                    $episode->setUpdatedAt(new DateTimeImmutable());
                    $this->entityManager->persist($episode);
                }
            }
            return $seenIds;
        }
        catch (ApiException $exception)
        {
            $this->logger->error($exception->getMessage());
            return null;
        }
    }
}
