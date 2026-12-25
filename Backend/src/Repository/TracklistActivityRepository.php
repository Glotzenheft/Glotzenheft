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

namespace App\Repository;

use App\Entity\User;
use App\Enum\MediaType;
use App\Enum\TracklistActivityType;
use App\Enum\TracklistStatus;
use App\Model\Request\Activity\TracklistActivitiesRequestDto;
use App\Model\Response\Activity\TracklistActivityDayResponseDto;
use App\Model\Response\Activity\TracklistActivityResponseDto;
use Doctrine\DBAL\Connection;
use Doctrine\DBAL\Query\QueryBuilder;

final readonly class TracklistActivityRepository
{
    public function __construct(private Connection $connection) {}

    public function countByUser(User $user, TracklistActivitiesRequestDto $request): int
    {
        return (int) $this->events($user, $request)->select('COUNT(*)')->fetchOne();
    }

    /** @return list<TracklistActivityResponseDto> */
    public function findByUser(User $user, TracklistActivitiesRequestDto $request): array
    {
        $order = $request->sortOrder->value;
        $rows = $this->events($user, $request)
            ->select(
                'e.event_type', 'e.event_date', 't.id', 't.tracklist_name', 't.status',
                't.start_date', 't.finish_date', 't.rating', 't.is_rewatching',
                'm.id AS media_id', 'm.adult', 'm.name', 'm.type', 't.custom_poster_path',
                's.poster_path AS season_poster', 'm.poster_path AS media_poster',
            )
            ->leftJoin('t', 'tracklist_season', 'ts', 'ts.tracklist_id = t.id')
            ->leftJoin('ts', 'season', 's', 's.id = ts.season_id')
            ->orderBy('e.event_date', $order)
            ->addOrderBy('e.tracklist_id', $order)
            ->addOrderBy("e.event_type <> 'started'", $order)
            ->setFirstResult(($request->page - 1) * $request->itemsPerPage)
            ->setMaxResults($request->itemsPerPage)
            ->fetchAllAssociative();

        return array_map(static fn (array $row) => new TracklistActivityResponseDto(
            TracklistActivityType::from($row['event_type']),
            $row['event_date'],
            (int) $row['id'],
            $row['tracklist_name'],
            TracklistStatus::from($row['status']),
            $row['start_date'],
            $row['finish_date'],
            $row['rating'] === null ? null : (int) $row['rating'],
            (bool) $row['is_rewatching'],
            (int) $row['media_id'],
            $row['name'],
            MediaType::from($row['type']),
            $row['custom_poster_path'],
            $row['season_poster'],
            $row['media_poster'],
            (bool) $row['adult'],
        ), $rows);
    }

    /** @return list<TracklistActivityDayResponseDto> */
    public function summarizeDays(User $user, TracklistActivitiesRequestDto $request, string $first, string $last): array
    {
        $rows = $this->events($user, $request)
            ->select(
                'DATE(e.event_date) AS day',
                "SUM(e.event_type = 'started') AS started",
                "SUM(e.event_type = 'completed') AS completed",
                "SUM(e.event_type = 'dropped') AS dropped",
            )
            ->andWhere('e.event_date >= :first AND e.event_date < DATE_ADD(:last, INTERVAL 1 DAY)')
            ->setParameter('first', $first)
            ->setParameter('last', $last)
            ->groupBy('day')
            ->orderBy('day', $request->sortOrder->value)
            ->fetchAllAssociative();

        return array_map(static fn (array $row) => new TracklistActivityDayResponseDto(
            $row['day'], (int) $row['started'], (int) $row['completed'], (int) $row['dropped'],
        ), $rows);
    }

    private function events(User $user, TracklistActivitiesRequestDto $request): QueryBuilder
    {
        // A start remains visible even if the same tracklist also has a dated outcome.
        $events = <<<'SQL'
            (SELECT id AS tracklist_id, start_date AS event_date, 'started' AS event_type
               FROM tracklist WHERE user_id = :owner AND start_date IS NOT NULL
             UNION ALL
             SELECT id, finish_date, status
               FROM tracklist WHERE user_id = :owner AND finish_date IS NOT NULL
               AND status IN ('completed', 'dropped'))
            SQL;
        $query = $this->connection->createQueryBuilder()
            ->from($events, 'e')
            ->innerJoin('e', 'tracklist', 't', 't.id = e.tracklist_id')
            ->innerJoin('t', 'media', 'm', 'm.id = t.media_id')
            ->setParameter('owner', $user->getId());

        if ($user->isSfwMode()) {
            $query->andWhere('m.adult = 0');
        }
        if ($request->eventType !== null) {
            $query->andWhere('e.event_type = :event')->setParameter('event', $request->eventType->value);
        }
        if ($request->mediaType !== null) {
            $query->andWhere('m.type = :media')->setParameter('media', $request->mediaType->value);
        }
        if ($request->isRewatching !== null) {
            $query->andWhere('t.is_rewatching = :rewatch')->setParameter('rewatch', (int) $request->isRewatching);
        }
        if ($request->dateFrom !== null) {
            $query->andWhere('e.event_date >= :dateFrom')->setParameter('dateFrom', $request->dateFrom);
        }
        if ($request->dateTo !== null) {
            $query->andWhere('e.event_date < DATE_ADD(:dateTo, INTERVAL 1 DAY)')->setParameter('dateTo', $request->dateTo);
        }
        $search = trim($request->search);
        if ($search !== '') {
            $query->andWhere('(LOCATE(LOWER(:search), LOWER(m.name)) > 0 OR LOCATE(LOWER(:search), LOWER(t.tracklist_name)) > 0)')
                ->setParameter('search', $search);
        }

        return $query;
    }
}
