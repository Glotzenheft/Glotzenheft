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

namespace App\Enum\Feature;

use App\Attribute\FeatureDefinition;
use App\Enum\Feature;
use App\Enum\FeatureCategory;

enum StatisticFeature: string implements Feature
{
    #[FeatureDefinition(
        name: 'Sehzeit pro Tag',
        description: 'Zeigt die tägliche Sehzeit im gewählten Zeitraum.',
        category: FeatureCategory::STATISTICS,
    )]
    case WATCH_TIME_PER_DAY = 'statistics.watch_time_per_day';

    #[FeatureDefinition(
        name: 'Bewertungsstatistik',
        description: 'Zeigt die Verteilung der eigenen Tracklistenbewertungen.',
        category: FeatureCategory::STATISTICS,
    )]
    case USER_RATINGS = 'statistics.user_ratings';
}
