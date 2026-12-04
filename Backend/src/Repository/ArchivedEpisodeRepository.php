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

use App\Entity\ArchivedEpisode;
use App\Entity\User;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\DBAL\Connection;
use Doctrine\Persistence\ManagerRegistry;
use RuntimeException;

/** @extends ServiceEntityRepository<ArchivedEpisode> */
final class ArchivedEpisodeRepository extends ServiceEntityRepository
{
    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, ArchivedEpisode::class);
    }

    public function dismiss(int $id, User $owner): bool
    {
        return $this->getEntityManager()->getConnection()->delete('archived_episode', [
            'id' => $id, 'user_id' => $owner->getId(),
        ]) === 1;
    }

    public function archiveEpisode(int $episodeId, string $token): void
    {
        $this->getEntityManager()->getConnection()->transactional(function (Connection $db) use ($episodeId, $token): void {
            $row = $db->fetchAssociative(
                'SELECT s.tmdb_missing_since AS season_missing_since FROM episode e JOIN season s ON s.id = e.season_id
                 WHERE e.id = ? AND e.tmdb_verification_token = ?
                   AND e.tmdb_missing_since IS NOT NULL AND e.tmdb_missing_confirmed_at IS NOT NULL FOR UPDATE',
                [$episodeId, $token]
            );
            if ($row === false) {
                return;
            }
            if ($row['season_missing_since'] !== null) {
                // A whole missing season has its own lifecycle. A later sync can queue this episode again.
                $db->update('episode', ['tmdb_verification_token' => null], ['id' => $episodeId]);
                return;
            }

            // The episode lock blocks new foreign keys. Lock existing sightings against concurrent edits.
            $sightings = $db->fetchFirstColumn('SELECT id FROM tracklist_episode WHERE episode_id = ? FOR UPDATE', [$episodeId]);
            $unmatchedActivity = $db->fetchOne(
                'SELECT a.id FROM watch_activity a LEFT JOIN tracklist_episode te ON te.id = a.tracklist_episode_id
                 LEFT JOIN tracklist_season ts ON ts.id = te.tracklist_season_id
                 LEFT JOIN tracklist t ON t.id = ts.tracklist_id
                 WHERE a.episode_id = ?
                   AND (NOT (te.episode_id <=> a.episode_id) OR NOT (t.id <=> a.tracklist_id)
                        OR NOT (t.user_id <=> a.user_id)) LIMIT 1 FOR UPDATE',
                [$episodeId]
            );
            if ($unmatchedActivity !== false) {
                throw new RuntimeException("Watch activity $unmatchedActivity has no matching sighting and owner.");
            }

            $archived = $db->executeStatement(
                "INSERT INTO archived_episode (user_id, source_sighting_id, archived_at, snapshot)
                 SELECT t.user_id, te.id, CURRENT_TIMESTAMP, JSON_OBJECT(
                     'seriesId', m.id, 'tmdbSeriesId', m.tmdb_id, 'seriesName', m.name,
                     'seasonId', s.id, 'tmdbSeasonId', s.tmdb_season_id, 'seasonNumber', s.season_number, 'seasonName', s.name,
                     'episodeId', e.id, 'tmdbEpisodeId', e.tmdb_episode_id, 'episodeNumber', e.episode_number,
                     'episodeName', e.name, 'runtime', e.runtime, 'tracklistId', t.id, 'tracklistName', t.tracklist_name,
                     'watchDate', te.watch_date, 'visibilityOverride', te.watch_visibility_override,
                     'tracklistVisibility', t.watch_visibility, 'createdAt', te.created_at, 'updatedAt', te.updated_at,
                     'activityWatchedAt', a.watched_at)
                 FROM tracklist_episode te JOIN episode e ON e.id = te.episode_id
                 JOIN season s ON s.id = e.season_id JOIN media m ON m.id = s.media_id
                 JOIN tracklist_season ts ON ts.id = te.tracklist_season_id JOIN tracklist t ON t.id = ts.tracklist_id
                 LEFT JOIN watch_activity a ON a.tracklist_episode_id = te.id
                 WHERE e.id = ? AND (a.id IS NULL OR a.episode_id = e.id)",
                [$episodeId]
            );
            if ((int) $archived !== count($sightings)) {
                throw new RuntimeException("Incomplete archive for episode $episodeId.");
            }

            $db->delete('tracklist_episode', ['episode_id' => $episodeId]);
            $db->delete('episode', ['id' => $episodeId]);
        });
    }
}
