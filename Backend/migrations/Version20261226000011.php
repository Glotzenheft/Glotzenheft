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

final class Version20261226000011 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Administration audit, site preferences and expiring suspensions';
    }

    public function isTransactional(): bool { return false; }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE user ADD suspended_until INT DEFAULT NULL, ADD INDEX idx_user_suspended_until (suspended_until)');
        $this->addSql('CREATE TABLE admin_audit (
            id INT AUTO_INCREMENT PRIMARY KEY, actor INT DEFAULT NULL, target INT DEFAULT NULL,
            action VARCHAR(48) NOT NULL, reason VARCHAR(300) NOT NULL, changes JSON NOT NULL,
            occurred_at INT NOT NULL, INDEX idx_admin_target (target, id)
        ) ENGINE=InnoDB');
        $this->addSql('CREATE TABLE site_policy (id INT NOT NULL PRIMARY KEY, preferences JSON NOT NULL) ENGINE=InnoDB');
        $this->addSql("INSERT INTO site_policy VALUES (1, '{}')");
    }

    public function down(Schema $schema): void
    {
        $this->abortIf((bool) $this->connection->fetchOne('SELECT 1 FROM admin_audit LIMIT 1'), 'Preserve administrative history.');
        $this->addSql('DROP TABLE admin_audit, site_policy');
        $this->addSql('ALTER TABLE user DROP INDEX idx_user_suspended_until, DROP suspended_until');
    }
}
