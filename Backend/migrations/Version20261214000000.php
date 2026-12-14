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

final class Version20261214000000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Add and backfill the tracklist counter for each tag.';
    }

    public function isTransactional(): bool
    {
        return false;
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE tracklist_tag ADD tracklist_counter INT NOT NULL DEFAULT 0');
        $this->addSql('UPDATE tracklist_tag t SET tracklist_counter =
            (SELECT COUNT(*) FROM tracklist_tracklist_tag l WHERE l.tracklist_tag_id = t.id)');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE tracklist_tag DROP COLUMN tracklist_counter');
    }
}
