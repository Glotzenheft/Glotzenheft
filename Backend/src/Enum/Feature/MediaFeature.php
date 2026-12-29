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

enum MediaFeature: string implements Feature
{
    #[FeatureDefinition(
        name: 'Medien-ID ermitteln',
        description: 'Lokale Kennung eines TMDB-Mediums abrufen.',
        category: FeatureCategory::MEDIA,
    )]
    case LOOKUP = 'media.lookup';

    #[FeatureDefinition(
        name: 'Filmdetails',
        description: 'Filme mit ihren Mediendaten öffnen.',
        category: FeatureCategory::MEDIA,
    )]
    case MOVIES = 'media.movies';

    #[FeatureDefinition(
        name: 'Seriendetails',
        description: 'Serien einschließlich ihrer lokalen Staffeln öffnen.',
        category: FeatureCategory::MEDIA,
    )]
    case SERIES = 'media.series';

    #[FeatureDefinition(
        name: 'Staffeldetails abrufen',
        description: 'Zusätzliche TMDB-Details einer Staffel laden.',
        category: FeatureCategory::MEDIA,
        requires: [self::SERIES],
    )]
    case SEASON = 'media.season';

    #[FeatureDefinition(
        name: 'Filmempfehlungen',
        description: 'Ähnliche Filme und Empfehlungen abrufen.',
        category: FeatureCategory::MEDIA,
    )]
    case MOVIE_RECOMMENDATIONS = 'media.movie_recommendations';

    #[FeatureDefinition(
        name: 'Serienempfehlungen',
        description: 'Ähnliche Serien und Empfehlungen abrufen.',
        category: FeatureCategory::MEDIA,
    )]
    case SERIES_RECOMMENDATIONS = 'media.series_recommendations';
}
