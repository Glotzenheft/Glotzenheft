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

final class Version20261203000002 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Track pending and confirmed TMDB absence checks for seasons and episodes.';
    }

    public function up(Schema $schema): void
    {
        foreach (['season', 'episode'] as $table) {
            $this->addSql("ALTER TABLE $table ADD tmdb_verification_token VARCHAR(32) DEFAULT NULL, ADD tmdb_missing_confirmed_at DATETIME DEFAULT NULL COMMENT '(DC2Type:datetime_immutable)'");
        }
    }

    public function down(Schema $schema): void
    {
        foreach (['season', 'episode'] as $table) {
            $this->addSql("ALTER TABLE $table DROP tmdb_verification_token, DROP tmdb_missing_confirmed_at");
        }
    }
}
