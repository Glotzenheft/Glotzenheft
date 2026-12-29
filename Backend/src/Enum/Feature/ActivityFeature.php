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

enum ActivityFeature: string implements Feature
{
    #[FeatureDefinition(
        name: 'Sehaktivitäten',
        description: 'Den Sehverlauf von Serien und Filmen abrufen.',
        category: FeatureCategory::ACTIVITIES,
    )]
    case WATCH = 'activities.watch';

    #[FeatureDefinition(
        name: 'Tracklistenaktivitäten',
        description: 'Aktivitäten zu eigenen Tracklisten abrufen.',
        category: FeatureCategory::ACTIVITIES,
        requires: [TracklistFeature::READ],
    )]
    case TRACKLISTS = 'activities.tracklists';

    #[FeatureDefinition(
        name: 'Aktivitäten je Medium',
        description: 'Sehverlauf eines Films oder einer Serie abrufen.',
        category: FeatureCategory::ACTIVITIES,
        requires: [self::WATCH],
    )]
    case MEDIA = 'activities.media';

    #[FeatureDefinition(
        name: 'Aktivitäten je Tracklist Tag',
        description: 'Sehverlauf je Tracklist Tag anschauen.',
        category: FeatureCategory::ACTIVITIES,
        requires: [self::WATCH, TagFeature::READ],
    )]
    case TAGS = 'activities.tags';
}
