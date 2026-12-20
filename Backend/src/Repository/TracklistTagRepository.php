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
     * @param User $user
     * @param int $id
     * @return TracklistTag|null
     */
    public function findTagWithTracklistsByIdAndUser(User $user, int $id): ?TracklistTag
    {
        return $this->createQueryBuilder('tag')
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
            ->andWhere('tag.user = :user')
            ->setParameter('id', $id)
            ->setParameter('user', $user)

            ->getQuery()
            ->getOneOrNullResult();
    }

    /**
     * @param User $user
     * @return array
     */
    public function findAllTagsWithTracklistsByUser(User $user): array
    {
        return $this->createQueryBuilder('tag')
            ->addSelect('tracklists')
            ->leftJoin('tag.tracklists', 'tracklists')

            ->addSelect('partial media.{id, originalName, name, posterPath, type}')
            ->leftJoin('tracklists.media', 'media')

            ->andWhere('tag.user = :user')
            ->setParameter('user', $user)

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
        return $this->createQueryBuilder('tag')
            ->select('partial tag.{id, tagName, tracklistCounter, tracklistTagType, color, description, slug, isSpoiler, isAdult, createdAt, updatedAt}')
            ->andWhere('tag.id = :id')
            ->andWhere('tag.user = :user')
            ->setParameter('id', $id)
            ->setParameter('user', $user)
            ->getQuery()
            ->getOneOrNullResult();
    }

    /**
     * @param User $user
     * @return array
     */
    public function findAllLightTagsByUser(User $user): array
    {
        return $this->createQueryBuilder('tag')
            ->select('partial tag.{id, tagName, tracklistCounter, tracklistTagType, color, description, slug, isSpoiler, isAdult, createdAt, updatedAt}')
            ->andWhere('tag.user = :user')
            ->setParameter('user', $user)
            ->getQuery()
            ->getResult();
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
