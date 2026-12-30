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

enum EpisodeFeature: string implements Feature
{
    #[FeatureDefinition(
        name: 'Episode tracken',
        description: 'Sichtungen in einer Trackliste anlegen, bearbeiten und entfernen.',
        category: FeatureCategory::EPISODES,
        requires: [TracklistFeature::READ],
    )]
    case MANAGE = 'episodes.manage';

    #[FeatureDefinition(
        name: 'Episoden gesammelt bearbeiten',
        description: 'Mehrere Sichtungen einer Staffel in einem Aufruf bearbeiten.',
        category: FeatureCategory::EPISODES,
        requires: [self::MANAGE],
    )]
    case BULK = 'episodes.bulk';

    #[FeatureDefinition(
        name: 'Archiv anzeigen',
        description: 'Archivierte Episoden und Staffeln einsehen.',
        category: FeatureCategory::EPISODES,
        requires: [TracklistFeature::READ],
    )]
    case ARCHIVE = 'episodes.archive';

    #[FeatureDefinition(
        name: 'Archiveinträge entfernen',
        description: 'Einträge aus dem Episoden- und Staffelarchiv ausblenden.',
        category: FeatureCategory::EPISODES,
        requires: [self::ARCHIVE],
    )]
    case DISMISS = 'episodes.dismiss';
}
