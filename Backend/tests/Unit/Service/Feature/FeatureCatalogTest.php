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

namespace App\Tests\Unit\Service\Feature;

use App\Attribute\FeatureDefinition;
use App\Enum\Feature;
use App\Enum\Feature\StatisticFeature;
use App\Enum\FeatureCategory;
use App\Enum\FeatureState;
use App\Service\Feature\FeatureCatalog;
use LogicException;
use PHPUnit\Framework\TestCase;

final class FeatureCatalogTest extends TestCase
{
    public function testDiscoversStatisticsWithoutManualRegistration(): void
    {
        $catalog = new FeatureCatalog();
        $definition = $catalog->find('statistics.watch_time_per_day');
        self::assertNotNull($definition);
        self::assertSame('Sehzeit pro Tag', $definition->name);
        self::assertSame(FeatureCategory::STATISTICS, $definition->category);
        self::assertSame(FeatureState::DISABLED, $definition->defaultState);
        self::assertArrayHasKey('statistics.user_ratings', $catalog->all());
        self::assertNull($catalog->find('unknown.feature'));
    }

    public function testCombinesDomainsAndKeepsExplicitDefaults(): void
    {
        $catalog = new FeatureCatalog([StatisticFeature::class, ExampleFeature::class]);
        self::assertSame(FeatureState::INTERNAL, $catalog->find('example.summary')?->defaultState);
        self::assertNotNull($catalog->find(StatisticFeature::USER_RATINGS->value));
    }

    public function testRejectsDuplicateKeysAcrossDomains(): void
    {
        $this->expectException(LogicException::class);
        $this->expectExceptionMessage('Duplicate feature key: statistics.user_ratings');
        new FeatureCatalog([StatisticFeature::class, DuplicateFeature::class]);
    }

    public function testRejectsCircularDependencies(): void
    {
        $this->expectException(LogicException::class);
        $this->expectExceptionMessage('Circular or missing feature dependency: example.loop');
        new FeatureCatalog([CircularFeature::class]);
    }

    public function testRejectsMissingDependencies(): void
    {
        $this->expectException(LogicException::class);
        $this->expectExceptionMessage('Circular or missing feature dependency: statistics.user_ratings');
        new FeatureCatalog([DependentFeature::class]);
    }

    public function testRequiresMetadata(): void
    {
        $this->expectException(LogicException::class);
        $this->expectExceptionMessage('Expected one FeatureDefinition for example.missing');
        new FeatureCatalog([MissingDefinitionFeature::class]);
    }

    public function testRejectsInvalidKeys(): void
    {
        $this->expectException(LogicException::class);
        $this->expectExceptionMessage('Invalid feature key');
        new FeatureCatalog([InvalidKeyFeature::class]);
    }
}

enum CircularFeature: string implements Feature
{
    #[FeatureDefinition('Test', 'Zyklus', FeatureCategory::STATISTICS, requires: [self::LOOP])]
    case LOOP = 'example.loop';
}

enum DependentFeature: string implements Feature
{
    #[FeatureDefinition('Test', 'Abhängigkeit', FeatureCategory::STATISTICS, requires: [StatisticFeature::USER_RATINGS])]
    case DEPENDENT = 'example.dependent';
}

enum ExampleFeature: string implements Feature
{
    #[FeatureDefinition('Test', 'Testauswertung', FeatureCategory::STATISTICS, FeatureState::INTERNAL)]
    case SUMMARY = 'example.summary';
}

enum DuplicateFeature: string implements Feature
{
    #[FeatureDefinition('Test', 'Testauswertung', FeatureCategory::STATISTICS)]
    case DUPLICATE = 'statistics.user_ratings';
}

enum MissingDefinitionFeature: string implements Feature
{
    case MISSING = 'example.missing';
}

enum InvalidKeyFeature: string implements Feature
{
    #[FeatureDefinition('Test', 'Testauswertung', FeatureCategory::STATISTICS)]
    case INVALID = 'Invalid key';
}
