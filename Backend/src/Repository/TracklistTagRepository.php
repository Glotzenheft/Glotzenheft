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

use App\Entity\TracklistTag;
use App\Entity\User;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\ORM\QueryBuilder;
use Doctrine\Persistence\ManagerRegistry;

/**
 * @extends ServiceEntityRepository<TracklistTag>
 */
class TracklistTagRepository extends ServiceEntityRepository
{
    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, TracklistTag::class);
    }

    /**
     * @param list<int> $ids
     * @return list<TracklistTag>
     */
    public function visibleSelection(User $user, array $ids): array
    {
        return $this->visibleTags($user)->andWhere('tag.id IN (:ids)')
            ->setParameter('ids', $ids)->getQuery()->getResult();
    }

    private function visibleTags(User $user): QueryBuilder
    {
        $query = $this->createQueryBuilder('tag')
            ->where('tag.user = :user')->setParameter('user', $user);
        if ($user->isSfwMode()) {
            $query->andWhere('tag.isAdult = false');
        }

        return $query;
    }

    /**
     * @param User $user
     * @param int $id
     * @return TracklistTag|null
     */
    public function findTagWithTracklistsByIdAndUser(User $user, int $id): ?TracklistTag
    {
        return $this->visibleTags($user)
            ->addSelect('tracklists')
            ->leftJoin('tag.tracklists', 'tracklists')
            ->addSelect('linkedTags')
            ->leftJoin('tracklists.tracklistTags', 'linkedTags')

            ->addSelect('tracklistSeason')
            ->leftJoin('tracklists.tracklistSeason', 'tracklistSeason')

            ->addSelect('media')
            ->leftJoin('tracklists.media', 'media')

            ->addSelect('season')
            ->leftJoin('tracklistSeason.season', 'season')

            ->andWhere('tag.id = :id')
            ->setParameter('id', $id)

            ->getQuery()
            ->getOneOrNullResult();
    }

    /**
     * @param User $user
     * @return list<TracklistTag>
     */
    public function findAllTagsWithTracklistsByUser(User $user): array
    {
        return $this->visibleTags($user)
            ->addSelect('tracklists')
            ->leftJoin('tag.tracklists', 'tracklists')

            ->addSelect('partial media.{id, adult, originalName, name, posterPath, type}')
            ->leftJoin('tracklists.media', 'media')
            ->getQuery()
            ->getResult();
    }

    /**
     * @param User $user
     * @param int $id
     * @return TracklistTag|null
     */
    public function findLightTagByIdAndUser(User $user, int $id): ?TracklistTag
    {
        return $this->visibleTags($user)
            ->select('partial tag.{id, tagName, tracklistCounter, tracklistTagType, color, description, slug, isSpoiler, isAdult, createdAt, updatedAt}')
            ->andWhere('tag.id = :id')
            ->setParameter('id', $id)
            ->getQuery()
            ->getOneOrNullResult();
    }

    /**
     * @param User $user
     * @return list<TracklistTag>
     */
    public function findAllLightTagsByUser(User $user): array
    {
        return $this->visibleTags($user)
            ->select('partial tag.{id, tagName, tracklistCounter, tracklistTagType, color, description, slug, isSpoiler, isAdult, createdAt, updatedAt}')
            ->getQuery()
            ->getResult();
    }

    /** @return array<int, int> */
    public function visibleTracklistCounts(User $user): array
    {
        $rows = $this->createQueryBuilder('tag')
            ->select('tag.id AS id', 'COUNT(t.id) AS amount')
            ->join('tag.tracklists', 't')
            ->join('t.media', 'm')
            ->where('tag.user = :user AND t.user = :user')
            ->andWhere('tag.isAdult = false AND m.adult = false')
            ->setParameter('user', $user)
            ->groupBy('tag.id')
            ->getQuery()->getArrayResult();

        return array_column($rows, 'amount', 'id');
    }

    public function adjustTracklistCounter(int $tagId, int $delta): void
    {
        $this->getEntityManager()->getConnection()->executeStatement(
            'UPDATE tracklist_tag
             SET tracklist_counter = CASE WHEN tracklist_counter + :change < 0 THEN 0
                                          ELSE tracklist_counter + :delta END
             WHERE id = :id',
            ['change' => $delta, 'delta' => $delta, 'id' => $tagId]
        );
    }

    public function syncTracklistCounters(?int $userId, bool $dryRun): int
    {
        $db = $this->getEntityManager()->getConnection();
        $actual = '(SELECT COUNT(*) FROM tracklist_tracklist_tag l WHERE l.tracklist_tag_id = t.id)';
        $where = " WHERE t.tracklist_counter <> $actual";
        $params = [];
        if ($userId !== null) {
            $where .= ' AND t.user_id = :userId';
            $params['userId'] = $userId;
        }

        if ($dryRun) {
            return (int) $db->fetchOne('SELECT COUNT(*) FROM tracklist_tag t' . $where, $params);
        }

        return (int) $db->executeStatement("UPDATE tracklist_tag t SET tracklist_counter = $actual" . $where, $params);
    }
}
