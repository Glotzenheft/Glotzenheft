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

final class Version20261207000000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Use the composite index expected by the Doctrine Messenger transport.';
    }

    public function isTransactional(): bool
    {
        return false;
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE messenger_messages
            DROP INDEX IDX_75EA56E0FB7336F0,
            DROP INDEX IDX_75EA56E0E3BD61CE,
            DROP INDEX IDX_75EA56E016BA31DB,
            ADD INDEX IDX_75EA56E0FB7336F0E3BD61CE16BA31DBBF396750 (queue_name, available_at, delivered_at, id)');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE messenger_messages
            DROP INDEX IDX_75EA56E0FB7336F0E3BD61CE16BA31DBBF396750,
            ADD INDEX IDX_75EA56E0FB7336F0 (queue_name),
            ADD INDEX IDX_75EA56E0E3BD61CE (available_at),
            ADD INDEX IDX_75EA56E016BA31DB (delivered_at)');
    }
}
