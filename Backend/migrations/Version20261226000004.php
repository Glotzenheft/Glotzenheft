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

final class Version20261226000004 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Keep a bounded security history per account.';
    }

    public function isTransactional(): bool
    {
        return false;
    }

    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE security_event (
            id INT AUTO_INCREMENT NOT NULL, user_id INT NOT NULL,
            type VARCHAR(32) NOT NULL, occurred_at INT NOT NULL,
            PRIMARY KEY (id), INDEX idx_security_history (user_id, id),
            CONSTRAINT fk_security_user FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE
        ) ENGINE = InnoDB');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('DROP TABLE security_event');
    }
}
