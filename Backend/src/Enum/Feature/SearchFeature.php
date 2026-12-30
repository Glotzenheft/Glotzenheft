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

enum SearchFeature: string implements Feature
{
    #[FeatureDefinition(
        name: 'Übergreifende Suche',
        description: 'Gemeinsam nach Medien und Personen suchen, einschließlich der bisherigen Suchroute.',
        category: FeatureCategory::SEARCH,
        publicSearch: true,
    )]
    case MULTI = 'search.multi';

    #[FeatureDefinition(
        name: 'Filmsuche',
        description: 'TMDB nach Filmen durchsuchen.',
        category: FeatureCategory::SEARCH,
        publicSearch: true,
    )]
    case MOVIES = 'search.movies';

    #[FeatureDefinition(
        name: 'Seriensuche',
        description: 'TMDB nach Serien durchsuchen.',
        category: FeatureCategory::SEARCH,
        publicSearch: true,
    )]
    case SERIES = 'search.series';

    #[FeatureDefinition(
        name: 'Personensuche',
        description: 'TMDB nach Personen durchsuchen.',
        category: FeatureCategory::SEARCH,
        publicSearch: true,
    )]
    case PEOPLE = 'search.people';

    #[FeatureDefinition(
        name: 'Persönliche Filmsuche',
        description: 'Filmergebnisse mit eigenen Tracklisten und Genres ergänzen.',
        category: FeatureCategory::SEARCH,
        requires: [self::MOVIES, TracklistFeature::READ],
    )]
    case PERSONAL_MOVIES = 'search.personal_movies';

    #[FeatureDefinition(
        name: 'Persönliche Seriensuche',
        description: 'Serienergebnisse mit eigenen Tracklisten und Fortschritt ergänzen.',
        category: FeatureCategory::SEARCH,
        requires: [self::SERIES, TracklistFeature::READ],
    )]
    case PERSONAL_SERIES = 'search.personal_series';
}
