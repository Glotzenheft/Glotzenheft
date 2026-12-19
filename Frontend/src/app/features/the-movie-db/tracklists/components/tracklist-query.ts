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

import { inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, CanActivateFn, ParamMap, Router } from '@angular/router';
import { map } from 'rxjs';
import { accountStorageKey, TRACKLIST_OVERVIEW_PREFIX } from '../../../../core/constants/device-preferences';
import { MediaType } from '../../media/models/enums/media-type.enum';
import { TracklistStatusEnum } from '../tracklist/models/enums/tracklist-status.enum';
import { TracklistQuery } from '../tracklist/models/request/tracklist-overview-request.dto';

export const sortOptions: { label: string; value: TracklistQuery['sortBy'] }[] = [
    { label: 'Name', value: 'tracklistName' },
    { label: 'Erscheinungsdatum', value: 'releaseDate' },
    { label: 'Anzahl Episoden', value: 'episodeCount' },
    { label: 'Bewertung', value: 'tracklistRating' },
    { label: 'Startdatum', value: 'tracklistStartDateTime' },
    { label: 'Enddatum', value: 'tracklistFinishDateTime' },
];

export const scores = Array.from({ length: 10 }, (_, index) => String(10 - index));

function selected<T extends string>(value: string | null, options: T[]): T[] {
    return value?.split(',').filter((item): item is T => options.includes(item as T)) ?? [];
}

function readQuery(params: Pick<ParamMap, 'get'>): TracklistQuery {
    return {
        search: params.get('search')?.slice(0, 255) ?? '',
        sortBy: sortOptions.find((option) => option.value === params.get('sortBy'))?.value ?? 'tracklistName',
        sortOrder: params.get('sortOrder') === 'desc' ? 'desc' : 'asc',
        status: selected(params.get('status'), Object.values(TracklistStatusEnum)),
        mediaType: selected(params.get('mediaType'), Object.values(MediaType)),
        rating: selected(params.get('rating'), ['rated', 'unrated', ...scores]),
    };
}

export function injectTracklistQuery() {
    return toSignal(inject(ActivatedRoute).queryParamMap.pipe(map(readQuery)), { requireSync: true });
}

function preferences(query: TracklistQuery): Record<string, string> {
    const params: Record<string, string> = {};
    if (query.status.length) params['status'] = query.status.join(',');
    if (query.mediaType.length) params['mediaType'] = query.mediaType.join(',');
    if (query.rating.length) params['rating'] = query.rating.join(',');
    if (query.sortBy !== 'tracklistName') params['sortBy'] = query.sortBy;
    if (query.sortOrder === 'desc') params['sortOrder'] = 'desc';
    return params;
}

// Restore before the first API call. Query-only changes (including reset) stay on the active route.
export const restoreTracklistPreferences: CanActivateFn = (route, state) => {
    const fields = ['search', 'status', 'mediaType', 'rating', 'sortBy', 'sortOrder'];
    if (fields.some((field) => route.queryParamMap.has(field))) return true;
    const key = accountStorageKey(TRACKLIST_OVERVIEW_PREFIX);
    if (!key) return true;

    let saved: string | null;
    try {
        saved = localStorage.getItem(key);
    } catch {
        return true;
    }
    if (!saved) return true;
    const params = preferences(readQuery(new URLSearchParams(saved)));
    if (!Object.keys(params).length) return true;
    const url = inject(Router).parseUrl(state.url);
    Object.assign(url.queryParams, params);
    return url;
};

export function saveTracklistPreferences(query: TracklistQuery): void {
    const key = accountStorageKey(TRACKLIST_OVERVIEW_PREFIX);
    if (!key) return;
    const saved = new URLSearchParams(preferences(query)).toString();
    try {
        if (saved) localStorage.setItem(key, saved);
        else localStorage.removeItem(key);
    } catch {
        // URL filters still work if storage is blocked or full.
    }
}
