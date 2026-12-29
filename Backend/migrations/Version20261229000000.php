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

final class Version20261229000000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Store per-account tag templates and their reusable tag selections';
    }

    public function isTransactional(): bool { return false; }

    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE tracklist_tag_template (
            id INT AUTO_INCREMENT NOT NULL, user_id INT NOT NULL,
            name VARCHAR(100) NOT NULL, description LONGTEXT DEFAULT NULL, color VARCHAR(7) DEFAULT NULL,
            PRIMARY KEY (id), UNIQUE INDEX uniq_tag_template_name (user_id, name),
            CONSTRAINT fk_tag_template_user FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE
        ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE = InnoDB');
        $this->addSql('CREATE TABLE tracklist_tag_template_tag (
            template_id INT NOT NULL, tag_id INT NOT NULL, PRIMARY KEY (template_id, tag_id),
            INDEX IDX_BA408A5FBAD26311 (tag_id),
            CONSTRAINT fk_selection_template FOREIGN KEY (template_id) REFERENCES tracklist_tag_template (id) ON DELETE CASCADE,
            CONSTRAINT fk_selection_tag FOREIGN KEY (tag_id) REFERENCES tracklist_tag (id) ON DELETE CASCADE
        ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE = InnoDB');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('DROP TABLE tracklist_tag_template_tag');
        $this->addSql('DROP TABLE tracklist_tag_template');
    }
}
