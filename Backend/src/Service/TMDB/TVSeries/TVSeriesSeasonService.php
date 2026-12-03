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
    public function getSeasonDetails(TVSeasonDetailDto $dto): TvSeasonDetails200Response
    {
        return $this->tvApi->tvSeasonDetails(
            series_id: $dto->tmdbId,
            season_number: $dto->seasonNumber,
            append_to_response: $dto->appendToResponse,
            language: $dto->language,
        );
    }

    /** @param TvSeriesDetails200ResponseSeasonsInner[] $seasons */
    public function syncSeasons(Media $media, array $seasons, string $language): void
    {
        $episodesById = [];
        foreach ($media->getSeasons() as $existingSeason) {
            foreach ($existingSeason->getEpisodes() as $episode) {
                $episodesById[$episode->getTmdbEpisodeID()] = $episode;
            }
        }

        foreach ($seasons as $summary) {
            $number = $summary->getSeasonNumber();
            if ($number !== null) {
                $this->syncSeason($media, $number, $language, $episodesById);
            }
        }
    }

    /** @param array<int, Episode> $episodesById */
    private function syncSeason(Media $media, int $seasonNumber, string $language, array &$episodesById): void
    {
        try
        {
            // TMDB API-Call
            $response = $this->tvApi->tvSeasonDetails(
                series_id: $media->getTmdbID(),
                season_number: $seasonNumber,
                language: $language
            );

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

            $incomingEpisodes = [];
            foreach ($response->getEpisodes() as $episodeData) {
                $id = $episodeData->getId();
                if ($id > 0) {
                    $incomingEpisodes[$id] = $episodeData;
                }
            }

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
                setter: fn($v) => $season->setEpisodeCount($v),
                currentValue: $season->getEpisodeCount(),
                newValue: count($incomingEpisodes)
            );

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
        }
        catch (ApiException $exception)
        {
            $this->logger->error($exception->getMessage());
        }
    }
}
