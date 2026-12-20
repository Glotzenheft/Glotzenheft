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

import { MediaType } from '../../media/models/enums/media-type.enum';
import { TRACKLIST_STATUS_LABELS_DE } from '../tracklist/models/constants/tracklist-status.constants';
import { TracklistStatusEnum } from '../tracklist/models/enums/tracklist-status.enum';
import { TracklistQuery } from '../tracklist/models/request/tracklist-overview-request.dto';
import { TracklistCardResponseDto } from '../tracklist/models/response/tracklist-card-response.dto';

export type FilterMode = 'include' | 'exclude';
export type FilterSelection = ReadonlyMap<string, FilterMode>;
export const scores = Array.from({ length: 10 }, (_, index) => String(10 - index));

type FilterOption = { value: string; label: string };
type FilterGroup = {
    key: 'status' | 'mediaType' | 'rating' | 'features';
    title: string;
    options: FilterOption[];
};

export const filterGroups: FilterGroup[] = [
    {
        key: 'status',
        title: 'Status',
        options: Object.values(TracklistStatusEnum).map((value) => ({
            value,
            label: TRACKLIST_STATUS_LABELS_DE[value],
        })),
    },
    {
        key: 'mediaType',
        title: 'Medientyp',
        options: [
            { label: 'Film', value: MediaType.MOVIE },
            { label: 'Serie', value: MediaType.TV_SHOW },
        ],
    },
    {
        key: 'rating',
        title: 'Bewertung',
        options: [
            { label: 'Bewertet', value: 'rated' },
            { label: 'Nicht bewertet', value: 'unrated' },
            ...scores.map((value) => ({ label: value + ' ★', value })),
        ],
    },
    {
        key: 'features',
        title: 'Trackliste',
        options: [
            { label: 'Sprache', value: 'language' },
            { label: 'Untertitel', value: 'subtitle' },
            { label: 'Erneut glotzen', value: 'rewatching' },
            { label: 'Kommentar', value: 'comment' },
            { label: 'Mindestens ein Tag', value: 'tags' },
            { label: 'Mehrere Tags', value: 'multipleTags' },
            { label: 'Startdatum', value: 'startDate' },
            { label: 'Enddatum', value: 'finishDate' },
            { label: 'Eigenes Poster', value: 'customPoster' },
            { label: 'Eigenes Erscheinungsdatum', value: 'customAirDate' },
        ],
    },
    {
        key: 'features',
        title: 'Serien',
        options: [
            { label: 'Gesehene Episoden', value: 'watched' },
            { label: 'Eigener Episodenbereich', value: 'episodeRange' },
            { label: 'Eigene Staffelnummer', value: 'customSeason' },
            { label: 'Eigene Teilnummer', value: 'customPart' },
        ],
    },
    {
        key: 'features',
        title: 'Mediendaten',
        options: [
            { label: '18+', value: 'adult' },
            { label: 'Poster vorhanden', value: 'poster' },
            { label: 'Erscheinungsdatum bekannt', value: 'releaseDate' },
            { label: 'Laufzeit bekannt', value: 'runtime' },
        ],
    },
];
export const filterOptions = filterGroups.flatMap((group) => group.options);
export const filterValues = filterOptions.map((option) => option.value);
export const featureValues = filterGroups
    .filter((group) => group.key === 'features')
    .flatMap((group) => group.options.map((option) => option.value));

export function selectionFromQuery(query: TracklistQuery): FilterSelection {
    const selection = new Map<string, FilterMode>();
    for (const value of [...query.status, ...query.mediaType, ...query.rating, ...query.features]) {
        selection.set(value, 'include');
    }
    for (const value of query.exclude) selection.set(value, 'exclude');
    return selection;
}

export function filterParams(selection: FilterSelection): Record<string, string | null> {
    const groups: Record<FilterGroup['key'] | 'exclude', string[]> = {
        status: [],
        mediaType: [],
        rating: [],
        features: [],
        exclude: [],
    };
    for (const group of filterGroups) {
        for (const { value } of group.options) {
            const mode = selection.get(value);
            if (mode) groups[mode === 'include' ? group.key : 'exclude'].push(value);
        }
    }
    return Object.fromEntries(Object.entries(groups).map(([key, values]) => [key, values.join(',') || null]));
}

function hasFeature(row: TracklistCardResponseDto, feature: string): boolean {
    switch (feature) {
        case 'language':
            return !!row.tracklistLanguage?.trim() && row.tracklistLanguage.trim() !== '-';
        case 'subtitle':
            return !!row.tracklistSubtitle?.trim() && row.tracklistSubtitle.trim() !== '-';
        case 'rewatching':
            return row.isRewatching;
        case 'tags':
            return row.tags?.length > 0;
        case 'multipleTags':
            return row.tags?.length > 1;
        case 'comment':
            return row.hasComment;
        case 'customPoster':
            return !!row.tracklistCustomPosterPath?.trim();
        case 'customAirDate':
            return !!row.tracklistCustomAirDate;
        case 'startDate':
            return !!row.tracklistStartDateTime;
        case 'finishDate':
            return !!row.tracklistFinishDateTime;
        case 'watched':
            return (row.watchedEpisodes ?? 0) > 0;
        case 'customSeason':
            return row.tracklistSeasonCustomSeasonNumber != null;
        case 'customPart':
            return row.tracklistSeasonCustomPartNumber != null;
        case 'episodeRange':
            return (
                row.tracklistSeasonFirstEpisodeNumber != null && row.tracklistSeasonLastEpisodeNumber != null
            );
        case 'poster':
            return !!(
                row.tracklistCustomPosterPath?.trim() ||
                row.mediaSeasonPosterPath?.trim() ||
                row.mediaPosterPath?.trim()
            );
        case 'releaseDate':
            return !!(row.tracklistCustomAirDate ?? row.mediaSeasonAirDate ?? row.mediaFirstAirDate);
        case 'adult':
            return row.mediaAdult;
        case 'runtime':
            return (row.mediaRunTime ?? 0) > 0;
        default:
            return false;
    }
}

export function matchesTracklist(query: TracklistQuery) {
    const search = query.search.toLowerCase();
    const excludedFeatures = query.exclude.filter((value) => featureValues.includes(value));
    const matchesRating = (rating: number | null, values: string[]) =>
        rating == null
            ? values.includes('unrated')
            : values.includes('rated') || values.includes(String(rating));
    return (row: TracklistCardResponseDto) =>
        (!search ||
            [row.tracklistName, row.mediaName, row.mediaOriginalName].some((name) =>
                name?.toLowerCase().includes(search),
            )) &&
        (!query.status.length || query.status.includes(row.tracklistStatus)) &&
        (!query.mediaType.length || query.mediaType.includes(row.mediaType)) &&
        (!query.rating.length || matchesRating(row.tracklistRating, query.rating)) &&
        !query.exclude.includes(row.tracklistStatus) &&
        !query.exclude.includes(row.mediaType) &&
        !matchesRating(row.tracklistRating, query.exclude) &&
        query.features.every((feature) => hasFeature(row, feature)) &&
        !excludedFeatures.some((feature) => hasFeature(row, feature));
}
