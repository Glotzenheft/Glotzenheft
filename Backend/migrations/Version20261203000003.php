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

final class Version20261203000003 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Keep a personal archive of sightings of missing TMDB episodes.';
    }

    public function up(Schema $schema): void
    {
        $this->addSql("CREATE TABLE archived_episode (
            id INT AUTO_INCREMENT NOT NULL, user_id INT NOT NULL, source_sighting_id INT NOT NULL,
            archived_at DATETIME NOT NULL COMMENT '(DC2Type:datetime_immutable)', snapshot JSON NOT NULL COMMENT '(DC2Type:json)',
            INDEX IDX_ARCHIVED_EPISODE_USER (user_id), UNIQUE INDEX uniq_archived_episode_sighting (source_sighting_id),
            PRIMARY KEY (id), FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE
        ) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci` ENGINE = InnoDB");
    }

    public function down(Schema $schema): void
    {
        $this->addSql('DROP TABLE archived_episode');
    }
}
