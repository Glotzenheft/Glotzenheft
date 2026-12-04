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

use App\Entity\ArchivedSeason;
use App\Entity\User;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\DBAL\Connection;
use Doctrine\Persistence\ManagerRegistry;
use RuntimeException;

/** @extends ServiceEntityRepository<ArchivedSeason> */
final class ArchivedSeasonRepository extends ServiceEntityRepository
{
    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, ArchivedSeason::class);
    }

    public function dismiss(int $id, User $owner): bool
    {
        return $this->getEntityManager()->getConnection()->delete('archived_season', [
            'id' => $id, 'user_id' => $owner->getId(),
        ]) === 1;
    }

    public function archiveSeason(int $seasonId, string $token): void
    {
        $this->getEntityManager()->getConnection()->transactional(function (Connection $db) use ($seasonId, $token): void {
            $season = $db->fetchAssociative(
                'SELECT s.id AS seasonId, s.tmdb_season_id AS tmdbSeasonId, s.season_number AS seasonNumber,
                        s.name AS seasonName, m.id AS seriesId, m.tmdb_id AS tmdbSeriesId, m.name AS seriesName
                 FROM season s JOIN media m ON m.id = s.media_id
                 WHERE s.id = ? AND s.tmdb_verification_token = ? AND s.tmdb_missing_since IS NOT NULL
                   AND s.tmdb_missing_confirmed_at IS NOT NULL FOR UPDATE', [$seasonId, $token]
            );
            if ($season === false) {
                return;
            }

            // Parent locks also prevent new child rows (including concurrent tracking and tag assignments).
            $db->fetchFirstColumn('SELECT id FROM episode WHERE season_id = ? FOR UPDATE', [$seasonId]);
            $lists = $db->fetchAllAssociativeIndexed(
                'SELECT t.id, t.user_id AS ownerId, t.media_id AS mediaId, t.tracklist_name AS tracklistName,
                        t.status, t.rating, t.comment, t.is_rewatching AS isRewatching, t.watch_visibility AS visibility,
                        t.start_date AS startDate, t.finish_date AS finishDate, t.custom_air_date AS customAirDate,
                        t.language, t.subtitle, t.custom_poster_path AS customPosterPath,
                        t.created_at AS createdAt, t.updated_at AS updatedAt, ts.id AS tracklistSeasonId,
                        ts.created_at AS tracklistSeasonCreatedAt, ts.updated_at AS tracklistSeasonUpdatedAt,
                        ts.start_episode_number AS startEpisodeNumber, ts.end_episode_number AS endEpisodeNumber,
                        ts.custom_season_number AS customSeasonNumber, ts.custom_part_number AS customPartNumber
                 FROM tracklist_season ts JOIN tracklist t ON t.id = ts.tracklist_id
                 WHERE ts.season_id = ? ORDER BY t.id FOR UPDATE', [$seasonId]
            );
            $tagsByList = $this->tagsByTracklist($db, $seasonId, $lists);
            $sightingsByList = $this->sightingsByTracklist($db, $season, $lists);
            $archivedAt = (new \DateTimeImmutable())->format('Y-m-d H:i:s');
            foreach ($lists as $id => $list) {
                $owner = $list['ownerId'];
                if ($list['mediaId'] !== $season['seriesId']) {
                    throw new RuntimeException("Series of tracklist $id differs from its season.");
                }
                $list['isRewatching'] = (bool) $list['isRewatching'];
                unset($list['ownerId'], $list['mediaId']);
                $snapshot = $season + $list + ['tracklistId' => $id, 'tags' => $tagsByList[$id] ?? [],
                    'sightings' => $sightingsByList[$id] ?? []];
                $db->insert('archived_season', [
                    'user_id' => $owner, 'source_tracklist_id' => $id, 'archived_at' => $archivedAt,
                    'snapshot' => json_encode($snapshot, JSON_THROW_ON_ERROR),
                ]);
            }

            $this->removeArchivedSources($db, $seasonId);
        });
    }

    /**
     * @param array<int, array<string, mixed>> $lists
     * @return array<int, list<array<string, mixed>>>
     */
    private function tagsByTracklist(Connection $db, int $seasonId, array $lists): array
    {
        $tags = $db->fetchAllAssociative(
            'SELECT ts.tracklist_id AS tracklistId, tag.user_id AS ownerId, tag.id, tag.tag_name AS name,
                    tag.tracklist_tag_type AS type, tag.color, tag.icon, tag.description, tag.slug,
                    tag.is_spoiler AS isSpoiler, tag.is_adult AS isAdult
             FROM tracklist_season ts JOIN tracklist_tracklist_tag link ON link.tracklist_id = ts.tracklist_id
             JOIN tracklist_tag tag ON tag.id = link.tracklist_tag_id
             WHERE ts.season_id = ? ORDER BY ts.tracklist_id, tag.id FOR UPDATE', [$seasonId]
        );
        $tagsByList = [];
        foreach ($tags as $tag) {
            $id = $tag['tracklistId'];
            if ($tag['ownerId'] !== $lists[$id]['ownerId']) {
                throw new RuntimeException("Tag owner differs from owner of tracklist $id.");
            }
            unset($tag['tracklistId'], $tag['ownerId']);
            $tag['isSpoiler'] = (bool) $tag['isSpoiler'];
            $tag['isAdult'] = (bool) $tag['isAdult'];
            $tagsByList[$id][] = $tag;
        }
        return $tagsByList;
    }

    /**
     * @param array<string, mixed> $season
     * @param array<int, array<string, mixed>> $lists
     * @return array<int, list<array<string, mixed>>>
     */
    private function sightingsByTracklist(Connection $db, array $season, array $lists): array
    {
        $sightings = $db->fetchAllAssociative(
            'SELECT ts.tracklist_id AS tracklistId, te.id AS sightingId, te.watch_date AS watchDate,
                    te.created_at AS createdAt, te.updated_at AS updatedAt, te.watch_visibility_override AS visibilityOverride,
                    e.id AS episodeId, e.tmdb_episode_id AS tmdbEpisodeId, e.episode_number AS episodeNumber,
                    e.name AS episodeName, e.runtime, e.season_id AS seasonId, a.watched_at AS activityWatchedAt,
                    a.id AS activityId, a.user_id AS activityOwner, a.tracklist_id AS activityList,
                    a.episode_id AS activityEpisode, a.media_id AS activityMedia
             FROM tracklist_season ts JOIN tracklist_episode te ON te.tracklist_season_id = ts.id
             JOIN episode e ON e.id = te.episode_id LEFT JOIN watch_activity a ON a.tracklist_episode_id = te.id
             WHERE ts.season_id = ? ORDER BY ts.tracklist_id, e.episode_number, te.id FOR UPDATE', [$season['seasonId']]
        );
        $sightingsByList = [];
        foreach ($sightings as $sighting) {
            $id = $sighting['tracklistId'];
            if ($sighting['seasonId'] !== $season['seasonId'] || ($sighting['activityId'] !== null && (
                $sighting['activityOwner'] !== $lists[$id]['ownerId'] || $sighting['activityList'] !== $id
                || $sighting['activityEpisode'] !== $sighting['episodeId'] || $sighting['activityMedia'] !== $season['seriesId']
            ))) {
                throw new RuntimeException("Sighting {$sighting['sightingId']} has inconsistent season or activity links.");
            }
            unset($sighting['tracklistId'], $sighting['seasonId'], $sighting['activityOwner'],
                $sighting['activityList'], $sighting['activityEpisode'], $sighting['activityMedia']);
            $sightingsByList[$id][] = $sighting;
        }
        return $sightingsByList;
    }

    private function removeArchivedSources(Connection $db, int $seasonId): void
    {
        $db->executeStatement('DELETE te FROM tracklist_episode te JOIN tracklist_season ts ON ts.id = te.tracklist_season_id
                               WHERE ts.season_id = ?', [$seasonId]);
        // Activities belonging to archived sightings have cascaded. Any remaining activity would be lost.
        if ($db->fetchOne('SELECT a.id FROM watch_activity a JOIN tracklist_season ts ON ts.tracklist_id = a.tracklist_id
                           WHERE ts.season_id = ? LIMIT 1 FOR UPDATE', [$seasonId]) !== false
            || $db->fetchOne('SELECT a.id FROM watch_activity a JOIN episode e ON e.id = a.episode_id
                              WHERE e.season_id = ? LIMIT 1 FOR UPDATE', [$seasonId]) !== false) {
            throw new RuntimeException("Season $seasonId contains a watch activity without a matching archived sighting.");
        }
        $db->executeStatement('DELETE t FROM tracklist t JOIN tracklist_season ts ON ts.tracklist_id = t.id
                               WHERE ts.season_id = ?', [$seasonId]);
        $db->delete('episode', ['season_id' => $seasonId]);
        $db->delete('season', ['id' => $seasonId]);
    }
}
