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
use App\Enum\MediaType;
use Closure;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\ORM\Query;
use Doctrine\Persistence\ManagerRegistry;
use Symfony\Component\HttpKernel\Exception\ServiceUnavailableHttpException;

/**
 * @extends ServiceEntityRepository<Media>
 */
class MediaRepository extends ServiceEntityRepository
{
    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, Media::class);
    }

    /** @param list<int> $ids
     *  @return list<int>
     */
    public function nonAdultSeriesIds(array $ids): array
    {
        if (!$ids) {
            return [];
        }
        return $this->createQueryBuilder('media')
            ->select('media.id')
            ->where('media.id IN (:ids) AND media.adult = false AND media.type = :type')
            ->setParameter('ids', $ids)
            ->setParameter('type', MediaType::TV)
            ->getQuery()->getSingleColumnResult();
    }

    /**
     * @template T
     * @param Closure(): T $sync
     * @return T
     */
    public function withTvSeriesSyncLock(int $tmdbId, Closure $sync): mixed
    {
        // The first import has no media row to lock yet. All app instances share this MariaDB lock.
        $connection = $this->getEntityManager()->getConnection();
        $key = '.tmdb.tv.' . $tmdbId;
        if ((int) $connection->fetchOne('SELECT GET_LOCK(CONCAT(DATABASE(), ?), 60)', [$key]) !== 1) {
            throw new ServiceUnavailableHttpException(5, 'TV series synchronization is busy.');
        }

        try {
            return $sync();
        } finally {
            $connection->fetchOne('SELECT RELEASE_LOCK(CONCAT(DATABASE(), ?))', [$key]);
        }
    }

    /**
     * @param int $id
     * @param bool $refresh
     * @return Media|null
     */
    public function findMediaWithSeasonsAndEpisodesById(
        int $id,
        bool $refresh = false,
    ): ?Media
    {
        $query = $this->createQueryBuilder('media')
            ->leftJoin('media.seasons', 'seasons')
            ->leftJoin('seasons.episodes', 'episodes')
            ->leftJoin('media.tmdbGenres', 'genres')
            ->addSelect('seasons', 'episodes', 'genres')

            ->where('media.id = :id')
            ->setParameter('id', $id)

            ->getQuery();
        if ($refresh) {
            $query->setHint(Query::HINT_REFRESH, true);
        }

        return $query->getOneOrNullResult();
    }

    /**
     * @param int $tmdbId
     * @param string $type
     * @return Media|null
     */
    public function findMediaWithSeasonsAndEpisodesByTmdbIdAndType(
        int $tmdbId,
        string $type
    ): ?Media
    {
        return $this->createQueryBuilder('media')
            ->leftJoin('media.seasons', 'seasons')
            ->leftJoin('seasons.episodes', 'episodes')
            ->leftJoin('media.tmdbGenres', 'genres')
            ->addSelect('seasons', 'episodes', 'genres')

            ->where('media.type = :type')
            ->andWhere('media.tmdbID = :tmdbId')
            ->setParameter('type', $type)
            ->setParameter('tmdbId', $tmdbId)

            ->getQuery()
            ->getOneOrNullResult();
    }
}
