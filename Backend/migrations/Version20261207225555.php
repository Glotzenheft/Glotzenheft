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

final class Version20261207225555 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Remove obsolete DBAL type comments from existing columns.';
    }

    public function isTransactional(): bool
    {
        return false;
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE archived_episode
            CHANGE archived_at archived_at DATETIME NOT NULL,
            CHANGE snapshot snapshot JSON NOT NULL');
        $this->addSql('ALTER TABLE archived_season
            CHANGE archived_at archived_at DATETIME NOT NULL,
            CHANGE snapshot snapshot JSON NOT NULL');
        $this->addSql('ALTER TABLE backup
            CHANGE created_at created_at DATETIME NOT NULL,
            CHANGE updated_at updated_at DATETIME DEFAULT NULL');
        $this->addSql('ALTER TABLE episode
            CHANGE created_at created_at DATETIME NOT NULL,
            CHANGE updated_at updated_at DATETIME DEFAULT NULL,
            CHANGE tmdb_missing_since tmdb_missing_since DATETIME DEFAULT NULL,
            CHANGE tmdb_missing_confirmed_at tmdb_missing_confirmed_at DATETIME DEFAULT NULL');
        $this->addSql('ALTER TABLE media
            CHANGE created_at created_at DATETIME NOT NULL,
            CHANGE updated_at updated_at DATETIME DEFAULT NULL');
        $this->addSql('ALTER TABLE season
            CHANGE created_at created_at DATETIME NOT NULL,
            CHANGE updated_at updated_at DATETIME DEFAULT NULL,
            CHANGE tmdb_missing_since tmdb_missing_since DATETIME DEFAULT NULL,
            CHANGE tmdb_missing_confirmed_at tmdb_missing_confirmed_at DATETIME DEFAULT NULL');
        $this->addSql('ALTER TABLE tmdbgenre
            CHANGE created_at created_at DATETIME NOT NULL,
            CHANGE updated_at updated_at DATETIME DEFAULT NULL');
        $this->addSql('ALTER TABLE tracklist
            CHANGE created_at created_at DATETIME NOT NULL,
            CHANGE updated_at updated_at DATETIME DEFAULT NULL,
            CHANGE start_date start_date DATETIME DEFAULT NULL,
            CHANGE finish_date finish_date DATETIME DEFAULT NULL,
            CHANGE custom_air_date custom_air_date DATE DEFAULT NULL');
        $this->addSql('ALTER TABLE tracklist_episode
            CHANGE created_at created_at DATETIME NOT NULL,
            CHANGE updated_at updated_at DATETIME DEFAULT NULL');
        $this->addSql('ALTER TABLE tracklist_season
            CHANGE created_at created_at DATETIME NOT NULL,
            CHANGE updated_at updated_at DATETIME DEFAULT NULL');
        $this->addSql('ALTER TABLE tracklist_tag
            CHANGE created_at created_at DATETIME NOT NULL,
            CHANGE updated_at updated_at DATETIME DEFAULT NULL');
        $this->addSql('ALTER TABLE `user`
            CHANGE roles roles JSON NOT NULL,
            CHANGE terms_accepted_at terms_accepted_at DATETIME NOT NULL,
            CHANGE created_at created_at DATETIME NOT NULL,
            CHANGE updated_at updated_at DATETIME DEFAULT NULL');
        $this->addSql('ALTER TABLE watch_activity
            CHANGE watched_at watched_at DATETIME DEFAULT NULL,
            CHANGE created_at created_at DATETIME NOT NULL,
            CHANGE updated_at updated_at DATETIME DEFAULT NULL');
        $this->addSql('ALTER TABLE messenger_messages
            CHANGE created_at created_at DATETIME NOT NULL,
            CHANGE available_at available_at DATETIME NOT NULL,
            CHANGE delivered_at delivered_at DATETIME DEFAULT NULL');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE archived_episode
            CHANGE archived_at archived_at DATETIME NOT NULL COMMENT \'(DC2Type:datetime_immutable)\',
            CHANGE snapshot snapshot JSON NOT NULL COMMENT \'(DC2Type:json)\'');
        $this->addSql('ALTER TABLE archived_season
            CHANGE archived_at archived_at DATETIME NOT NULL COMMENT \'(DC2Type:datetime_immutable)\',
            CHANGE snapshot snapshot JSON NOT NULL COMMENT \'(DC2Type:json)\'');
        $this->addSql('ALTER TABLE backup
            CHANGE created_at created_at DATETIME NOT NULL COMMENT \'(DC2Type:datetime_immutable)\',
            CHANGE updated_at updated_at DATETIME DEFAULT NULL COMMENT \'(DC2Type:datetime_immutable)\'');
        $this->addSql('ALTER TABLE episode
            CHANGE created_at created_at DATETIME NOT NULL COMMENT \'(DC2Type:datetime_immutable)\',
            CHANGE updated_at updated_at DATETIME DEFAULT NULL COMMENT \'(DC2Type:datetime_immutable)\',
            CHANGE tmdb_missing_since tmdb_missing_since DATETIME DEFAULT NULL COMMENT \'(DC2Type:datetime_immutable)\',
            CHANGE tmdb_missing_confirmed_at tmdb_missing_confirmed_at DATETIME DEFAULT NULL COMMENT \'(DC2Type:datetime_immutable)\'');
        $this->addSql('ALTER TABLE media
            CHANGE created_at created_at DATETIME NOT NULL COMMENT \'(DC2Type:datetime_immutable)\',
            CHANGE updated_at updated_at DATETIME DEFAULT NULL COMMENT \'(DC2Type:datetime_immutable)\'');
        $this->addSql('ALTER TABLE messenger_messages
            CHANGE created_at created_at DATETIME NOT NULL COMMENT \'(DC2Type:datetime_immutable)\',
            CHANGE available_at available_at DATETIME NOT NULL COMMENT \'(DC2Type:datetime_immutable)\',
            CHANGE delivered_at delivered_at DATETIME DEFAULT NULL COMMENT \'(DC2Type:datetime_immutable)\'');
        $this->addSql('ALTER TABLE season
            CHANGE created_at created_at DATETIME NOT NULL COMMENT \'(DC2Type:datetime_immutable)\',
            CHANGE updated_at updated_at DATETIME DEFAULT NULL COMMENT \'(DC2Type:datetime_immutable)\',
            CHANGE tmdb_missing_since tmdb_missing_since DATETIME DEFAULT NULL COMMENT \'(DC2Type:datetime_immutable)\',
            CHANGE tmdb_missing_confirmed_at tmdb_missing_confirmed_at DATETIME DEFAULT NULL COMMENT \'(DC2Type:datetime_immutable)\'');
        $this->addSql('ALTER TABLE tmdbgenre
            CHANGE created_at created_at DATETIME NOT NULL COMMENT \'(DC2Type:datetime_immutable)\',
            CHANGE updated_at updated_at DATETIME DEFAULT NULL COMMENT \'(DC2Type:datetime_immutable)\'');
        $this->addSql('ALTER TABLE tracklist
            CHANGE start_date start_date DATETIME DEFAULT NULL COMMENT \'(DC2Type:datetime_immutable)\',
            CHANGE finish_date finish_date DATETIME DEFAULT NULL COMMENT \'(DC2Type:datetime_immutable)\',
            CHANGE custom_air_date custom_air_date DATE DEFAULT NULL COMMENT \'(DC2Type:date_immutable)\',
            CHANGE created_at created_at DATETIME NOT NULL COMMENT \'(DC2Type:datetime_immutable)\',
            CHANGE updated_at updated_at DATETIME DEFAULT NULL COMMENT \'(DC2Type:datetime_immutable)\'');
        $this->addSql('ALTER TABLE tracklist_episode
            CHANGE created_at created_at DATETIME NOT NULL COMMENT \'(DC2Type:datetime_immutable)\',
            CHANGE updated_at updated_at DATETIME DEFAULT NULL COMMENT \'(DC2Type:datetime_immutable)\'');
        $this->addSql('ALTER TABLE tracklist_season
            CHANGE created_at created_at DATETIME NOT NULL COMMENT \'(DC2Type:datetime_immutable)\',
            CHANGE updated_at updated_at DATETIME DEFAULT NULL COMMENT \'(DC2Type:datetime_immutable)\'');
        $this->addSql('ALTER TABLE tracklist_tag
            CHANGE created_at created_at DATETIME NOT NULL COMMENT \'(DC2Type:datetime_immutable)\',
            CHANGE updated_at updated_at DATETIME DEFAULT NULL COMMENT \'(DC2Type:datetime_immutable)\'');
        $this->addSql('ALTER TABLE `user`
            CHANGE roles roles JSON NOT NULL COMMENT \'(DC2Type:json)\',
            CHANGE terms_accepted_at terms_accepted_at DATETIME NOT NULL COMMENT \'(DC2Type:datetime_immutable)\',
            CHANGE created_at created_at DATETIME NOT NULL COMMENT \'(DC2Type:datetime_immutable)\',
            CHANGE updated_at updated_at DATETIME DEFAULT NULL COMMENT \'(DC2Type:datetime_immutable)\'');
        $this->addSql('ALTER TABLE watch_activity
            CHANGE watched_at watched_at DATETIME DEFAULT NULL COMMENT \'(DC2Type:datetime_immutable)\',
            CHANGE created_at created_at DATETIME NOT NULL COMMENT \'(DC2Type:datetime_immutable)\',
            CHANGE updated_at updated_at DATETIME DEFAULT NULL COMMENT \'(DC2Type:datetime_immutable)\'');
    }
}
