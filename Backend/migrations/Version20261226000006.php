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

final class Version20261226000006 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Store the required email removal proof and distinguish pending email actions';
    }

    public function isTransactional(): bool
    {
        return false;
    }

    public function up(Schema $schema): void
    {
        $this->addSql("ALTER TABLE account_email ADD require_email_code TINYINT(1) DEFAULT 0 NOT NULL,
            ADD purpose VARCHAR(20) DEFAULT 'add' NOT NULL");
    }

    public function down(Schema $schema): void
    {
        $this->addSql('UPDATE account_email SET pending = NULL, digest = NULL, expires_at = NULL, failures = 0');
        $this->addSql('ALTER TABLE account_email DROP require_email_code, DROP purpose');
    }
}
