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

final class Version20261226000012 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Separate public suspension notices from internal reasons and classify failed sign-ins';
    }

    public function isTransactional(): bool { return false; }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE user ADD suspension_message VARCHAR(500) DEFAULT NULL');
        $this->addSql('ALTER TABLE security_event ADD failure VARCHAR(32) DEFAULT NULL, ADD channel VARCHAR(16) DEFAULT NULL,
            ADD INDEX idx_login_failure (type, occurred_at)');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE security_event DROP INDEX idx_login_failure, DROP failure, DROP channel');
        $this->addSql('ALTER TABLE user DROP suspension_message');
    }
}
