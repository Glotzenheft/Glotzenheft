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

enum TagFeature: string implements Feature
{
    #[FeatureDefinition(
        name: 'Tags anzeigen',
        description: 'Tags und ihre Übersicht öffnen.',
        category: FeatureCategory::TAGS,
    )]
    case READ = 'tags.read';

    #[FeatureDefinition(
        name: 'Tags erstellen',
        description: 'Eigene Tags anlegen.',
        category: FeatureCategory::TAGS,
        requires: [self::READ],
    )]
    case CREATE = 'tags.create';

    #[FeatureDefinition(
        name: 'Tags bearbeiten',
        description: 'Namen, Kategorie und weitere Eigenschaften von Tags ändern.',
        category: FeatureCategory::TAGS,
        requires: [self::READ],
    )]
    case UPDATE = 'tags.update';

    #[FeatureDefinition(
        name: 'Tags löschen',
        description: 'Eigene Tags löschen.',
        category: FeatureCategory::TAGS,
        requires: [self::READ],
    )]
    case DELETE = 'tags.delete';

    #[FeatureDefinition(
        name: 'Tags zuordnen',
        description: 'Tags und Tracklisten verknüpfen oder trennen, auch beim Anlegen eines Tags.',
        category: FeatureCategory::TAGS,
        requires: [self::READ, TracklistFeature::READ],
    )]
    case ASSIGN = 'tags.assign';

    #[FeatureDefinition(
        name: 'Tags gesammelt zuordnen',
        description: 'Mehrere Verknüpfungen in einem Aufruf ändern.',
        category: FeatureCategory::TAGS,
        requires: [self::ASSIGN],
    )]
    case BULK = 'tags.bulk';

    #[FeatureDefinition(
        name: 'Tag-Vorlagen anzeigen',
        description: 'Vorlagen und enthaltene Tags öffnen.',
        category: FeatureCategory::TAGS,
        requires: [self::READ],
    )]
    case TEMPLATES = 'tags.templates';

    #[FeatureDefinition(
        name: 'Tag-Vorlagen verwalten',
        description: 'Vorlagen erstellen, ändern, löschen oder einzelne Tags entfernen.',
        category: FeatureCategory::TAGS,
        requires: [self::TEMPLATES],
    )]
    case MANAGE_TEMPLATES = 'tags.manage_templates';

    #[FeatureDefinition(
        name: 'Tag-Statistiken',
        description: 'Zeigt die Verteilung von Status und Bewertungen der Tracklisten eines Tags.',
        category: FeatureCategory::TAGS,
        requires: [self::READ, TracklistFeature::READ],
    )]
    case STATISTICS = 'tags.statistics';
}
