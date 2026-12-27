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

final class Version20261226000005 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Separate pending email challenges from unique verified account addresses';
    }

    public function isTransactional(): bool
    {
        return false;
    }

    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE account_email (
            user_id INT NOT NULL PRIMARY KEY,
            address VARCHAR(254) DEFAULT NULL, verified_at INT DEFAULT NULL,
            pending VARCHAR(254) DEFAULT NULL, digest VARCHAR(64) DEFAULT NULL,
            expires_at INT DEFAULT NULL, failures INT NOT NULL,
            UNIQUE INDEX uniq_verified_email (address),
            CONSTRAINT fk_email_user FOREIGN KEY (user_id) REFERENCES user (id) ON DELETE CASCADE
        ) ENGINE=InnoDB');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('DROP TABLE account_email');
    }
}
