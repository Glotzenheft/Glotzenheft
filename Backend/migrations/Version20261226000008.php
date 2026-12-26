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

final class Version20261226000008 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Store encrypted account authenticator secrets, replay counters and single-use recovery hashes';
    }

    public function isTransactional(): bool
    {
        return false;
    }

    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE account_mfa (
            user_id INT NOT NULL PRIMARY KEY, ciphertext VARCHAR(255) NOT NULL,
            last_step INT NOT NULL, recovery JSON NOT NULL,
            CONSTRAINT fk_mfa_user FOREIGN KEY (user_id) REFERENCES user (id) ON DELETE CASCADE
        ) ENGINE=InnoDB');
    }

    public function down(Schema $schema): void
    {
        $this->abortIf((bool) $this->connection->fetchOne('SELECT 1 FROM account_mfa LIMIT 1'), 'Disable active factors first.');
        $this->addSql('DROP TABLE account_mfa');
    }
}
