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

import { TMDB_ORIGINAL_IMAGE_PATH, TMDB_POSTER_PATH } from '../../../../../shared/variables/tmdb-vars';

export interface TracklistPosters {
    customPosterPath: string | null;
    seasonPosterPath: string | null;
    mediaPosterPath: string | null;
}

export function tracklistPosterPath(
    posters: TracklistPosters,
    preferred: 'media' | 'season' | 'custom' = 'custom',
    failed: readonly string[] = [],
): string {
    const season = posters.seasonPosterPath?.trim();
    const media = posters.mediaPosterPath?.trim();
    const custom = posters.customPosterPath?.trim();
    const paths = preferred === 'media' ? [media, season, custom]
        : preferred === 'season' ? [season, media, custom] : [custom, season, media];
    return paths.find(path => path && !failed.includes(path)) ?? '';
}

export function tracklistPosterUrl(path: string, original = false): string {
    const base = original ? TMDB_ORIGINAL_IMAGE_PATH : TMDB_POSTER_PATH;
    return base.replace(/\/+$/, '') + '/' + path.replace(/^\/+/, '');
}
