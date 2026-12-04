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
use App\Entity\Season;
use App\TmdbApi\Api\TVApi;
use App\TmdbApi\ApiException;
use Psr\Log\LoggerInterface;
use UnexpectedValueException;

final readonly class TmdbAvailabilityVerifier
{
    public function __construct(private TVApi $tvApi, private LoggerInterface $logger) {}

    public function isPresent(Season|Episode $item): bool
    {
        $season = $item instanceof Episode ? $item->getSeason() : $item;
        $seriesId = $season->getMedia()->getTmdbID();
        $targetId = $item instanceof Episode ? $item->getTmdbEpisodeID() : $season->getTmdbSeasonID();

        try {
            $details = $item instanceof Episode
                ? $this->tvApi->tvEpisodeDetails($seriesId, $season->getSeasonNumber(), $item->getEpisodeNumber())
                : $this->tvApi->tvSeasonDetails($seriesId, $season->getSeasonNumber());
            if ($details->getId() <= 0) {
                throw new UnexpectedValueException('Missing ID in TMDB detail response.');
            }
            if ($details->getId() === $targetId) {
                return true;
            }
        } catch (ApiException $exception) {
            if ($exception->getCode() !== 404) {
                throw $exception;
            }
        }

        // Detail URLs identify a numbered slot. Search the current series by stable ID before confirming absence.
        $series = $this->tvApi->tvSeriesDetails($seriesId);
        if ($series->getId() !== $seriesId || !is_array($series->getSeasons())) {
            throw new UnexpectedValueException('Incomplete TMDB series response.');
        }

        $summaries = [];
        $numbers = [];
        foreach ($series->getSeasons() as $summary) {
            $id = $summary?->getId();
            $number = $summary?->getSeasonNumber();
            if ($id <= 0 || $number === null || $number < 0 || isset($summaries[$id]) || isset($numbers[$number])) {
                throw new UnexpectedValueException('Invalid TMDB season list.');
            }
            $summaries[$id] = $summary;
            $numbers[$number] = true;
        }
        unset($numbers[0]); // Specials are excluded from number_of_seasons.
        if (count($numbers) !== $series->getNumberOfSeasons()) {
            throw new UnexpectedValueException('Incomplete TMDB season list.');
        }
        if ($item instanceof Season) {
            return isset($summaries[$targetId]);
        }

        foreach ($summaries as $seasonId => $summary) {
            $details = $this->tvApi->tvSeasonDetails($seriesId, $summary->getSeasonNumber());
            if ($details->getId() !== $seasonId || !is_array($details->getEpisodes())) {
                throw new UnexpectedValueException('Incomplete TMDB season response.');
            }
            $episodeIds = [];
            foreach ($details->getEpisodes() as $episode) {
                $id = $episode?->getId();
                if ($id <= 0 || isset($episodeIds[$id])) {
                    throw new UnexpectedValueException('Invalid TMDB episode list.');
                }
                $episodeIds[$id] = true;
            }
            if (isset($episodeIds[$targetId])) {
                if ($seasonId !== $season->getTmdbSeasonID()) {
                    $this->logger->warning('TMDB episode {id} now appears in season {new}; retaining local season {original}.', [
                        'id' => $targetId, 'new' => $seasonId, 'original' => $season->getTmdbSeasonID(),
                    ]);
                }
                return true;
            }
            if (count($episodeIds) !== $summary->getEpisodeCount()) {
                throw new UnexpectedValueException('Incomplete TMDB episode list.');
            }
        }

        return false;
    }
}
