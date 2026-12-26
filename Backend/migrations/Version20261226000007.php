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

final class Version20261226000007 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Add one expiring password reset per confirmed address and permanently remove legacy security answers';
    }

    public function isTransactional(): bool
    {
        return false;
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE account_email ADD reset_digest VARCHAR(64) DEFAULT NULL,
            ADD reset_expires_at INT DEFAULT NULL, ADD reset_version INT DEFAULT NULL,
            ADD UNIQUE INDEX uniq_reset_digest (reset_digest)');
        $this->addSql('ALTER TABLE `user` DROP security_question, DROP security_answer');
    }

    public function down(Schema $schema): void
    {
        $this->throwIrreversibleMigrationException('Removed security answers cannot be restored.');
    }
}
