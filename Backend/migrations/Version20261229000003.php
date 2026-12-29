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

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261229000003 extends AbstractMigration
{
    // Keep this snapshot independent from future catalog entries.
    private const FEATURES = [
        'tracklists.read',
        'tracklists.create',
        'tracklists.update',
        'tracklists.delete',
        'tracklists.search',
        'tracklists.filters',
        'episodes.manage',
        'episodes.bulk',
        'episodes.archive',
        'episodes.dismiss',
        'tags.read',
        'tags.create',
        'tags.update',
        'tags.delete',
        'tags.assign',
        'tags.bulk',
        'tags.templates',
        'tags.manage_templates',
        'media.lookup',
        'media.movies',
        'media.series',
        'media.season',
        'media.movie_recommendations',
        'media.series_recommendations',
        'search.multi',
        'search.movies',
        'search.series',
        'search.people',
        'search.personal_movies',
        'search.personal_series',
        'activities.watch',
        'activities.tracklists',
        'activities.media',
        'activities.tags',
    ];

    public function getDescription(): string
    {
        return 'Keep existing resource operations available on all existing plans when introducing feature checks';
    }

    public function up(Schema $schema): void
    {
        $added = array_diff(self::FEATURES, $this->connection->fetchFirstColumn('SELECT feature_key FROM feature_rule'));
        foreach ($added as $key) {
            $this->addSql('INSERT INTO feature_rule (feature_key, settings) VALUES (?, ?)', [$key, '{"state":"released"}']);
        }
        foreach ($this->connection->fetchAllKeyValue('SELECT id,settings FROM access_plan FOR UPDATE') as $id => $settings) {
            $plan = json_decode($settings, true, flags: JSON_THROW_ON_ERROR);
            $plan['features'] = array_values(array_unique(array_merge($plan['features'], $added)));
            $this->addSql('UPDATE access_plan SET settings=? WHERE id=?', [json_encode($plan, JSON_THROW_ON_ERROR), $id]);
        }
    }

    public function down(Schema $schema): void
    {
        $this->throwIrreversibleMigrationException('Do not discard individual plan assignments or release settings.');
    }
}
