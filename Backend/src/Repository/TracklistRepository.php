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

use App\Entity\Media;
use App\Entity\Tracklist;
use App\Entity\User;
use App\Model\Request\Tracklist\TracklistOverviewRequestDto;
use App\Enum\MediaType;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\ORM\Tools\Pagination\Paginator;
use Doctrine\Persistence\ManagerRegistry;
use SortDirection;

/**
 * @extends ServiceEntityRepository<Tracklist>
 */
class TracklistRepository extends ServiceEntityRepository
{
    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, Tracklist::class);
    }

    /** @return array{items: list<Tracklist>, total: int, filtered: int} */
    public function findOverviewPage(User $user, TracklistOverviewRequestDto $query): array
    {
        $qb = $this->createQueryBuilder('t')
            ->where('t.user = :user')->setParameter('user', $user);

        if ($query->search !== '' || $query->mediaType || in_array($query->sortBy, ['releaseDate', 'episodeCount'], true)) {
            $qb->join('t.media', 'm');
        }

        if ($query->search !== '') {
            $literal = strtr($query->search, ['!' => '!!', '%' => '!%', '_' => '!_']);
            $qb->andWhere("t.tracklistName LIKE :search ESCAPE '!' OR m.name LIKE :search ESCAPE '!' OR m.originalName LIKE :search ESCAPE '!'")
                ->setParameter('search', "%$literal%");
        }
        if ($query->status) {
            $qb->andWhere('t.status IN (:statuses)')->setParameter('statuses', $query->status);
        }
        if ($query->mediaType) {
            $qb->andWhere('m.type IN (:types)')->setParameter('types', $query->mediaType);
        }
        if ($query->rating) {
            $ratings = $qb->expr()->orX();
            if (in_array('unrated', $query->rating, true)) {
                $ratings->add('t.rating IS NULL');
            }
            if (in_array('rated', $query->rating, true)) {
                $ratings->add('t.rating IS NOT NULL');
            } elseif ($scores = array_diff($query->rating, ['unrated'])) {
                $ratings->add('t.rating IN (:scores)');
                $qb->setParameter('scores', array_values($scores));
            }
            $qb->andWhere($ratings);
        }

        $filtered = (int) (clone $qb)->select('COUNT(t.id)')->getQuery()->getSingleScalarResult();
        $total = $query->search !== '' || $query->status || $query->mediaType || $query->rating
            ? $this->count(['user' => $user]) : $filtered;
        $result = ['items' => [], 'total' => $total, 'filtered' => $filtered];
        if ($query->page > ceil($filtered / $query::PAGE_SIZE)) {
            return $result;
        }

        $sort = match ($query->sortBy) {
            'releaseDate' => 'COALESCE(t.customAirDate, s.airDate, m.firstAirDate)',
            'episodeCount' => "CASE WHEN m.type = 'movie' THEN 1
                WHEN ts.startEpisodeNumber IS NOT NULL AND ts.endEpisodeNumber IS NOT NULL
                THEN ts.endEpisodeNumber - ts.startEpisodeNumber + 1 ELSE COALESCE(s.episodeCount, 0) END",
            'tracklistRating' => 't.rating',
            'tracklistStartDateTime' => 't.startDate',
            'tracklistFinishDateTime' => 't.finishDate',
            default => 't.tracklistName',
        };
        // Apply the limit before joining the to-many tags so a page contains complete cards.
        $qb->select('t.id')->addSelect("$sort AS HIDDEN sortValue");
        if (in_array($query->sortBy, ['releaseDate', 'episodeCount'], true)) {
            $qb->leftJoin('t.tracklistSeason', 'ts')->leftJoin('ts.season', 's');
        }
        if (!in_array($query->sortBy, ['tracklistName', 'episodeCount'], true)) {
            $qb->addSelect("CASE WHEN $sort IS NULL THEN 1 ELSE 0 END AS HIDDEN missing")
                ->orderBy('missing', SortDirection::Ascending);
        }
        $ids = $qb->addOrderBy('sortValue', $query->sortOrder === 'desc' ? SortDirection::Descending : SortDirection::Ascending)
            ->addOrderBy('t.id', SortDirection::Ascending)
            ->setFirstResult(($query->page - 1) * $query::PAGE_SIZE)
            ->setMaxResults($query::PAGE_SIZE)
            ->getQuery()->getSingleColumnResult();

        $rows = $this->createQueryBuilder('t', 't.id')
            ->addSelect('m', 'ts', 's', 'tags')
            ->join('t.media', 'm')
            ->leftJoin('t.tracklistSeason', 'ts')
            ->leftJoin('ts.season', 's')
            ->leftJoin('t.tracklistTags', 'tags')
            ->where('t.user = :user AND t.id IN (:ids)')
            ->setParameter('user', $user)->setParameter('ids', $ids)
            ->getQuery()->getResult();
        foreach ($ids as $id) {
            if (isset($rows[$id])) {
                $result['items'][] = $rows[$id];
            }
        }

        return $result;
    }

    /**
     * @param list<int> $tmdbIds
     * @return list<array{tmdbId: int, id: int, name: string, status: string, season: ?int, part: ?int}>
     */
    public function findSearchTracklists(User $user, MediaType $type, array $tmdbIds): array
    {
        if (!$tmdbIds) {
            return [];
        }

        return $this->createQueryBuilder('t')
            ->select('m.tmdbID AS tmdbId', 't.id AS id', 't.tracklistName AS name', 't.status AS status',
                'COALESCE(ts.customSeasonNumber, s.seasonNumber) AS season', 'ts.customPartNumber AS part')
            ->join('t.media', 'm')
            ->leftJoin('t.tracklistSeason', 'ts')
            ->leftJoin('ts.season', 's')
            ->where('t.user = :user')
            ->andWhere('m.type = :type')
            ->andWhere('m.tmdbID IN (:ids)')
            ->setParameter('user', $user)
            ->setParameter('type', $type)
            ->setParameter('ids', $tmdbIds)
            ->orderBy('season', SortDirection::Ascending)
            ->addOrderBy('part', SortDirection::Ascending)
            ->addOrderBy('t.id', SortDirection::Descending)
            ->getQuery()
            ->getScalarResult();
    }

    /**
     * @return list<array{rating: int|string|null, ratingCount: int|string}>
     */
    public function countByRating(User $user): array
    {
        return $this->createQueryBuilder('tracklist')
            ->select('tracklist.rating AS rating', 'COUNT(tracklist.id) AS ratingCount')
            ->where('tracklist.user = :user')
            ->groupBy('tracklist.rating')
            ->orderBy('tracklist.rating', 'ASC')
            ->setParameter('user', $user)
            ->getQuery()
            ->getScalarResult();
    }

    /**
     * @param User $user
     * @param Media $media
     * @return array
     */
    public function findTracklistsByUserAndMediaWithSeasonsEpisodesAndTags(
        User $user,
        Media $media
    ): array
    {
        return $this->createQueryBuilder('t')
            ->leftJoin('t.tracklistSeason', 's')
            ->leftJoin('s.tracklistEpisodes', 'e')
            ->leftJoin('t.tracklistTags', 'tags')
            ->addSelect('s', 'e')
            ->addSelect('PARTIAL tags.{id, tagName, tracklistCounter, tracklistTagType, color, description, slug, isSpoiler, isAdult, createdAt, updatedAt}')
            ->where('t.user = :user')
            ->andWhere('t.media = :media')
            ->setParameter('user', $user)
            ->setParameter('media', $media)
            ->getQuery()
            ->getResult();
    }

    /**
     * @param int $tracklistId
     * @param User $user
     * @return Tracklist|null
     */
    public function findTracklistByTracklistIdAndUserWithSeasonEpisodesAndTags(
        int $tracklistId,
        User $user
    ): ?Tracklist
    {
        return $this->createQueryBuilder('tracklist')
            ->leftJoin('t.tracklistSeason', 'season')
            ->leftJoin('s.tracklistEpisodes', 'episodes')
            ->leftJoin('t.tracklistTags', 'tags')
            ->addSelect('season', 'episodes')
            ->addSelect('PARTIAL tags.{id, tagName, tracklistTagType, color, description, slug, isSpoiler, isAdult, createdAt, updatedAt}')

            ->where('tracklist.id = :tracklistId')
            ->andWhere('tracklist.user = :user')
            ->setParameter('tracklistId', $tracklistId)
            ->setParameter('user', $user)

            ->getQuery()
            ->getOneOrNullResult();
    }

    /**
     * @param User $user
     * @return array
     */
    public function findAllTracklistsByUserWithSeasonEpisodesAndTags(
        User $user
    ): array
    {
        return $this->createQueryBuilder('tracklist')
            ->leftJoin('tracklist.tracklistSeason', 'season')
            ->leftJoin('season.tracklistEpisodes', 'episodes')
            ->leftJoin('tracklist.tracklistTags', 'tags')
            ->addSelect('season', 'episodes')
            ->addSelect('PARTIAL tags.{id, tagName, tracklistTagType, color, description, slug, isSpoiler, isAdult, createdAt, updatedAt}')

            ->where('tracklist.user = :user')
            ->setParameter('user', $user)

            ->getQuery()
            ->getResult();
    }

    /**
     * @param User $user
     * @return array
     */
    public function findAllTracklistsByUserWithSeasonAndEpisodes(
        User $user
    ): array
    {
        return $this->createQueryBuilder('tracklist')
            ->leftJoin('tracklist.tracklistSeason', 'season')
            ->leftJoin('season.tracklistEpisodes', 'episodes')
            ->addSelect('season', 'episodes')

            ->where('tracklist.user = :user')
            ->setParameter('user', $user)

            ->getQuery()
            ->getResult();
    }

    /**
     * @param User $user
     * @return array
     */
    public function findAllSeriesTracklistsByUserWithSeasonAndEpisodes(
        User $user
    ): array
    {
        return $this->createQueryBuilder('tracklist')
            ->leftJoin('tracklist.tracklistSeason', 'season')
            ->leftJoin('season.tracklistEpisodes', 'episodes')
            ->join('tracklist.media', 'media')

            ->addSelect('season', 'episodes')

            ->where('tracklist.user = :user')
            ->setParameter('user', $user)

            ->andWhere('media.type = :type')
            ->setParameter('type', 'tv')

            ->getQuery()
            ->getResult();
    }

    /**
     * @param User $user
     * @return array
     */
    public function findAllTracklistsByUserWithMediaAndTags(
        User $user
    ): array
    {
        return $this->createQueryBuilder('tracklist')
            ->leftJoin('tracklist.tracklistTags', 'tags')
            ->leftJoin('tracklist.media', 'media')
            ->addSelect('PARTIAL media.{id, posterPath, type, createdAt, updatedAt}')
            ->addSelect('PARTIAL tags.{id, tagName, tracklistTagType, color, description, slug, isSpoiler, isAdult, createdAt, updatedAt}')

            ->where('tracklist.user = :user')
            ->setParameter('user', $user)

            ->getQuery()
            ->getResult();
    }


    /**
     *  Sucht Tracklisten eines Nutzers basierend auf dem Namen der Trackliste,
     *  oder dem hinterlegten Media-Namen.
     *
     * @param User $user
     * @param string $query
     * @param int $page
     * @param int $limit
     *
     * @return array
     */
    public function searchByUserAndQuery(
        User $user,
        string $query,
        int $page = 1,
        int $limit = 20
    ): array
    {
        $qb = $this->createQueryBuilder('t')
            ->addSelect('media', 'tracklistSeason', 'season')
            ->join('t.media', 'media')
            ->leftJoin('t.tracklistSeason', 'tracklistSeason')
            ->leftJoin('tracklistSeason.season', 'season')
            ->where('t.user = :user')
            ->setParameter('user', $user);

        $qb->andWhere(
            $qb->expr()->orX(
                $qb->expr()->like('LOWER(t.tracklistName)', ':query'),
                $qb->expr()->like('LOWER(media.name)', ':query'),
                $qb->expr()->like('LOWER(media.originalName)', ':query')
            )
        )->setParameter('query', '%' . mb_strtolower($query) . '%');

        $qb->setFirstResult(($page - 1) * $limit)->setMaxResults($limit);

        $paginator = new Paginator($qb);
        return [
            'results' => iterator_to_array($paginator),
            'total'   => count($paginator),
        ];
    }

    /**
     * Finds the count of watched episodes for a given list of tracklist IDs.
     *
     * @param array<int> $tracklistIds
     * @return array<int, int> An associative array mapping tracklistId to its watched episodes count.
     */
    public function findWatchedEpisodesCountForTracklists(array $tracklistIds): array
    {
        if (empty($tracklistIds)) {
            return [];
        }

        $qb = $this->getEntityManager()->createQueryBuilder();
        $counts = $qb
            ->select('t.id as tracklistId', 'COUNT(te.id) as watchedEpisodesCount')
            ->from(Tracklist::class, 't')
            ->join('t.tracklistSeason', 'ts')
            ->join('ts.tracklistEpisodes', 'te')
            ->where($qb->expr()->in('t.id', ':tracklistIds'))
            ->groupBy('t.id')
            ->setParameter('tracklistIds', $tracklistIds)
            ->getQuery()
            ->getResult();

        return array_column($counts, 'watchedEpisodesCount', 'tracklistId');
    }
}
