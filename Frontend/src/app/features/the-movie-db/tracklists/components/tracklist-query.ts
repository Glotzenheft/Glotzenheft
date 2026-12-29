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

import { FeatureAccess } from '../../../../core/auth/feature-access';
import { SfwService } from '../../../../core/settings/sfw.service';
import { computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, CanActivateFn, ParamMap, Router } from '@angular/router';
import { accountStorageKey, TRACKLIST_OVERVIEW_PREFIX } from '../../../../core/constants/device-preferences';
import { MediaType } from '../../media/models/enums/media-type.enum';
import { TracklistStatusEnum } from '../tracklist/models/enums/tracklist-status.enum';
import { TracklistQuery } from '../tracklist/models/request/tracklist-overview-request.dto';
import { featureValues, filterValues, scores } from './tracklist-filters';

export const sortOptions: { label: string; value: TracklistQuery['sortBy'] }[] = [
    { label: 'Tracklistenname', value: 'tracklistName' },
    { label: 'Medientitel', value: 'mediaName' },
    { label: 'Originaltitel', value: 'mediaOriginalName' },
    { label: 'Erstellt am', value: 'createdAt' },
    { label: 'Zuletzt geändert', value: 'updatedAt' },
    { label: 'Anzahl Tags', value: 'tagCount' },
    { label: 'Gesehene Episoden', value: 'watchedEpisodes' },
    { label: 'Laufzeit', value: 'mediaRunTime' },
    { label: 'Erscheinungsdatum', value: 'releaseDate' },
    { label: 'Anzahl Episoden', value: 'episodeCount' },
    { label: 'Bewertung', value: 'tracklistRating' },
    { label: 'Startdatum', value: 'tracklistStartDateTime' },
    { label: 'Enddatum', value: 'tracklistFinishDateTime' },
];

function selected<T extends string>(value: string | null, options: T[]): T[] {
    return [...new Set(value?.split(',').filter((item): item is T => options.includes(item as T)))];
}

function readQuery(params: Pick<ParamMap, 'get'>, sfw: boolean): TracklistQuery {
    const visible = (value: string) => !sfw || value !== 'adult';
    const exclude = selected(params.get('exclude'), filterValues).filter(visible);
    const included = <T extends string>(key: string, values: T[]) =>
        selected(params.get(key), values).filter((value) => !exclude.includes(value));
    return {
        search: params.get('search')?.slice(0, 255) ?? '',
        sortBy: sortOptions.find((option) => option.value === params.get('sortBy'))?.value ?? 'tracklistName',
        sortOrder: params.get('sortOrder') === 'desc' ? 'desc' : 'asc',
        status: included('status', Object.values(TracklistStatusEnum)),
        mediaType: included('mediaType', Object.values(MediaType)),
        features: included('features', featureValues).filter(visible),
        exclude,
        rating: included('rating', ['rated', 'unrated', ...scores]),
    };
}

export function injectTracklistQuery() {
    const sfw = inject(SfwService);
    const params = toSignal(inject(ActivatedRoute).queryParamMap, { requireSync: true });
    const access = inject(FeatureAccess);
    return computed(() => {
        const query = readQuery(params(), sfw.restricted());
        if (!access.allowed('tracklists.search')) query.search = '';
        if (!access.allowed('tracklists.filters')) {
            query.status = [];
            query.mediaType = [];
            query.rating = [];
            query.features = [];
            query.exclude = [];
        }
        if (!access.allowed('tags.read')) {
            const keep = (value:string) => !['tags','multipleTags'].includes(value);
            query.features = query.features.filter(keep);
            query.exclude = query.exclude.filter(keep);
            if (query.sortBy === 'tagCount') query.sortBy = 'tracklistName';
        }
        return query;
    });
}

function preferences(query: TracklistQuery): Record<string, string> {
    const params: Record<string, string> = {};
    if (query.status.length) params['status'] = query.status.join(',');
    if (query.mediaType.length) params['mediaType'] = query.mediaType.join(',');
    if (query.rating.length) params['rating'] = query.rating.join(',');
    if (query.features.length) params['features'] = query.features.join(',');
    if (query.exclude.length) params['exclude'] = query.exclude.join(',');
    if (query.sortBy !== 'tracklistName') params['sortBy'] = query.sortBy;
    if (query.sortOrder === 'desc') params['sortOrder'] = 'desc';
    return params;
}

// Restore before the first API call. Query-only changes (including reset) stay on the active route.
export const restoreTracklistPreferences: CanActivateFn = (route, state) => {
    const fields = ['search', 'status', 'mediaType', 'rating', 'features', 'exclude', 'sortBy', 'sortOrder'];
    if (fields.some((field) => route.queryParamMap.has(field))) return true;
    const sfw = inject(SfwService).restricted();
    const key = accountStorageKey(TRACKLIST_OVERVIEW_PREFIX, sfw);
    if (!key) return true;

    let saved: string | null;
    try {
        saved = localStorage.getItem(key);
    } catch {
        return true;
    }
    if (!saved) return true;
    const params = preferences(readQuery(new URLSearchParams(saved), sfw));
    if (!Object.keys(params).length) return true;
    const url = inject(Router).parseUrl(state.url);
    Object.assign(url.queryParams, params);
    return url;
};

export function saveTracklistPreferences(query: TracklistQuery, sfw: boolean): void {
    const key = accountStorageKey(TRACKLIST_OVERVIEW_PREFIX, sfw);
    if (!key) return;
    const saved = new URLSearchParams(preferences(query)).toString();
    try {
        if (saved) localStorage.setItem(key, saved);
        else localStorage.removeItem(key);
    } catch {
        // URL filters still work if storage is blocked or full.
    }
}
