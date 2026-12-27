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

final class Version20261226000003 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Store mobile sign-ins and single-use refresh token hashes.';
    }

    public function isTransactional(): bool
    {
        return false;
    }

    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE mobile_device (
            id VARCHAR(32) NOT NULL, user_id INT NOT NULL, version INT NOT NULL, label VARCHAR(64) NOT NULL,
            created_at INT NOT NULL, last_active INT NOT NULL, expires_at INT NOT NULL,
            access_hash VARCHAR(64) NOT NULL, access_expires_at INT NOT NULL,
            PRIMARY KEY (id), UNIQUE INDEX uniq_mobile_access (access_hash),
            INDEX idx_mobile_expiry (expires_at), INDEX idx_mobile_user (user_id),
            CONSTRAINT fk_mobile_user FOREIGN KEY (user_id) REFERENCES `user` (id) ON DELETE CASCADE
        ) ENGINE = InnoDB');
        $this->addSql('CREATE TABLE mobile_refresh_token (
            token_hash VARCHAR(64) NOT NULL, device_id VARCHAR(32) NOT NULL, consumed_at INT DEFAULT NULL,
            PRIMARY KEY (token_hash), INDEX idx_refresh_device (device_id),
            CONSTRAINT fk_refresh_device FOREIGN KEY (device_id) REFERENCES mobile_device (id) ON DELETE CASCADE
        ) ENGINE = InnoDB');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('DROP TABLE mobile_refresh_token');
        $this->addSql('DROP TABLE mobile_device');
    }
}
