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

namespace App\Tests\Integration;

use Doctrine\DBAL\Connection;
use Symfony\Bundle\FrameworkBundle\Console\Application;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Tester\CommandTester;

final class ListFeaturesCommandTest extends KernelTestCase
{
    public function testListsStoredRulesAndFiltersOnlyUnconfiguredKeys(): void
    {
        $app = new Application(self::bootKernel());
        $tester = new CommandTester($app->find('glotzenheft:features:list'));
        $db = self::getContainer()->get(Connection::class);
        $db->beginTransaction();
        try {
            $db->update('feature_rule', ['settings' => '{"state":"beta"}'], ['feature_key' => 'activities.watch']);
            $db->delete('feature_rule', ['feature_key' => 'activities.tags']);
            $db->insert('access_plan', ['name' => 'CLI-Test', 'archived' => 1,
                'settings' => '{"features":["activities.watch"]}']);

            self::assertSame(Command::SUCCESS, $tester->execute([]));
            self::assertMatchesRegularExpression('/activities\.watch.*disabled.*beta.*CLI-Test \(archiviert\)/', $tester->getDisplay());
            self::assertMatchesRegularExpression('/activities\.tags.*disabled.*Neu/', $tester->getDisplay());

            self::assertSame(Command::SUCCESS, $tester->execute(['--only-new' => true]));
            self::assertStringContainsString('activities.tags', $tester->getDisplay());
            self::assertStringNotContainsString('activities.watch', $tester->getDisplay());
        } finally {
            $db->rollBack();
        }
    }

    public function testOfflineOptionsAndInvalidCombinations(): void
    {
        $app = new Application(self::bootKernel());
        $tester = new CommandTester($app->find('glotzenheft:features:list'));
        self::assertSame(Command::SUCCESS, $tester->execute(['--catalog-only' => true]));
        self::assertStringContainsString('Vorgabe', $tester->getDisplay());
        self::assertStringNotContainsString('Aktueller Status', $tester->getDisplay());
        self::assertSame(Command::SUCCESS, $tester->execute(['--typescript' => true]));
        self::assertStringStartsWith('export type FeatureKey', $tester->getDisplay());
        foreach (['--catalog-only', '--typescript'] as $option) {
            self::assertSame(Command::INVALID, $tester->execute(['--only-new' => true, $option => true]));
        }
    }
}
