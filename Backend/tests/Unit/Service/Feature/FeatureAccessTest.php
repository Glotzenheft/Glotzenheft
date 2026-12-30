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

use App\Service\Feature\FeatureAccessService;
use App\Service\Feature\FeatureAdministration;
use DateTimeImmutable;
use PHPUnit\Framework\TestCase;
use Symfony\Component\HttpKernel\Exception\UnprocessableEntityHttpException;

final class FeatureAccessTest extends TestCase
{
    public function testCalendarPeriodsClampAndKeepLocalTime(): void
    {
        $jan = new DateTimeImmutable('2028-01-31 13:15 Europe/Berlin');
        $feb = new DateTimeImmutable('2028-02-29 13:15 Europe/Berlin');
        $next = new DateTimeImmutable('2029-02-28 13:15 Europe/Berlin');
        self::assertSame($feb->getTimestamp(), FeatureAdministration::expiry($jan->getTimestamp(), 'month', ''));
        self::assertSame($next->getTimestamp(), FeatureAdministration::expiry($feb->getTimestamp(), 'year', ''));
        self::assertSame((new DateTimeImmutable('2028-04-01 00:00 Europe/Berlin'))->getTimestamp(),
            FeatureAdministration::expiry($jan->getTimestamp(), 'custom', '2028-03-31'));
        self::assertNull(FeatureAdministration::expiry($jan->getTimestamp(), 'unlimited', ''));
        $this->expectException(UnprocessableEntityHttpException::class);
        FeatureAdministration::expiry($jan->getTimestamp(), 'custom', '2028-02-30');
    }

    public function testOnlyMatchingActiveExceptionCanUnlockAFunction(): void
    {
        foreach (['internal' => 'internal', 'released' => 'regular', 'beta' => 'beta', 'disabled' => null] as $state => $expected) {
            foreach (['internal','regular','beta'] as $kind) {
                $account = ['plan' => ['features' => []], 'groups' => [],
                    'exceptions' => ['example.summary' => ['kind' => $kind, 'until' => 100]]];
                $rule = ['state' => $state, 'requiresPlan' => false];
                self::assertSame($expected === $kind, FeatureAccessService::reason('example.summary', $account, $rule, 99) !== null);
                self::assertNull(FeatureAccessService::reason('example.summary', $account, $rule, 100));
            }
        }
    }
}
