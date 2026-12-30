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

final class Version20261229000002 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Add dynamic plans, feature rules, test groups and optional account grants';
    }

    public function isTransactional(): bool { return false; }

    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE access_plan (
            id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(64) NOT NULL, UNIQUE INDEX UNIQ_2B833D7B5E237E06 (name),
            fallback TINYINT(1) DEFAULT NULL, UNIQUE INDEX UNIQ_2B833D7B31197A42 (fallback), archived TINYINT(1) NOT NULL, settings JSON NOT NULL
        ) ENGINE=InnoDB');
        $this->addSql('CREATE TABLE feature_rule (feature_key VARCHAR(160) PRIMARY KEY, settings JSON NOT NULL) ENGINE=InnoDB');
        $this->addSql('CREATE TABLE feature_group (id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(64) NOT NULL, UNIQUE INDEX UNIQ_A49E4ECC5E237E06 (name)) ENGINE=InnoDB');
        $this->addSql('CREATE TABLE account_access (
            user_id INT PRIMARY KEY, plan_id INT DEFAULT NULL, starts_at BIGINT DEFAULT NULL,
            expires_at BIGINT DEFAULT NULL, settings JSON NOT NULL,
            FOREIGN KEY (user_id) REFERENCES user (id) ON DELETE CASCADE,
            INDEX IDX_215DE527E899029B (plan_id), FOREIGN KEY (plan_id) REFERENCES access_plan (id)
        ) ENGINE=InnoDB');
        $keys = ['statistics.watch_time_per_day', 'statistics.user_ratings', 'tags.statistics'];
        foreach ($keys as $key) {
            $this->addSql('INSERT INTO feature_rule VALUES (?, ?)', [$key, '{"state":"released"}']);
        }
        foreach (['Standard', 'Premium'] as $name) {
            $this->addSql('INSERT INTO access_plan (name, fallback, archived, settings) VALUES (?, ?, 0, ?)', [
                $name, $name === 'Standard' ? 1 : null,
                json_encode(['features' => $keys, 'badge' => $name === 'Premium' ? 'gold' : 'none'], JSON_THROW_ON_ERROR),
            ]);
        }
    }

    public function down(Schema $schema): void
    {
        $this->abortIf((bool) $this->connection->fetchOne('SELECT 1 FROM account_access LIMIT 1'), 'Preserve account grants.');
        $this->addSql('DROP TABLE account_access');
        $this->addSql('DROP TABLE feature_group, feature_rule, access_plan');
    }
}
