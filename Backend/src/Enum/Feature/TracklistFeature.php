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

enum TracklistFeature: string implements Feature
{
    #[FeatureDefinition(
        name: 'Tracklisten anzeigen',
        description: 'Eigene Tracklisten mit Staffeln und Fortschritt öffnen.',
        category: FeatureCategory::TRACKLISTS,
    )]
    case READ = 'tracklists.read';

    #[FeatureDefinition(
        name: 'Tracklisten erstellen',
        description: 'Neue Tracklisten für Filme und Serien anlegen.',
        category: FeatureCategory::TRACKLISTS,
        requires: [self::READ],
    )]
    case CREATE = 'tracklists.create';

    #[FeatureDefinition(
        name: 'Tracklisten bearbeiten',
        description: 'Status, Bewertung, Zeitangaben, Notizen und Darstellung ändern.',
        category: FeatureCategory::TRACKLISTS,
        requires: [self::READ],
    )]
    case UPDATE = 'tracklists.update';

    #[FeatureDefinition(
        name: 'Tracklisten löschen',
        description: 'Eigene Tracklisten einschließlich ihres Fortschritts löschen.',
        category: FeatureCategory::TRACKLISTS,
        requires: [self::READ],
    )]
    case DELETE = 'tracklists.delete';

    #[FeatureDefinition(
        name: 'Tracklisten durchsuchen',
        description: 'Namen in der Suche und in der Übersicht suchen.',
        category: FeatureCategory::TRACKLISTS,
        requires: [self::READ],
    )]
    case SEARCH = 'tracklists.search';

    #[FeatureDefinition(
        name: 'Tracklisten filtern',
        description: 'Die Übersicht nach Status, Medientyp, Bewertungen und Merkmalen filtern.',
        category: FeatureCategory::TRACKLISTS,
        requires: [self::READ],
    )]
    case FILTERS = 'tracklists.filters';
}
