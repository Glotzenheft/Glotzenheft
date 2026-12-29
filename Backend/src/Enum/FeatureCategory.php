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

namespace App\Enum;

enum FeatureCategory: string
{
    case ACTIVITIES = 'activities';
    case MEDIA = 'media';
    case SEARCH = 'search';
    case TRACKLISTS = 'tracklists';
    case EPISODES = 'episodes';
    case TAGS = 'tags';
    case STATISTICS = 'statistics';

    public function label(): string
    {
        return match ($this) {
            self::ACTIVITIES => 'Aktivitäten',
            self::MEDIA => 'Medien',
            self::SEARCH => 'Suche',
            self::TRACKLISTS => 'Tracklisten',
            self::EPISODES => 'Episoden und Archiv',
            self::TAGS => 'Tags',
            self::STATISTICS => 'Statistiken',
        };
    }
}
