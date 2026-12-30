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

import { ParamMap } from '@angular/router';
import { TracklistStatusEnum } from '../tracklists/tracklist/models/enums/tracklist-status.enum';

export type HitKind = 'movie' | 'tv' | 'person';
export type SearchType = HitKind | 'multi';
export type SearchView = 'cards' | 'compact' | 'detailed';

export interface RecommendationSource {
    type: 'movie' | 'tv';
    id: number;
}

export interface SearchQuery {
    q: string;
    type: SearchType | 'all';
    page: number;
    year?: number;
}

export function readSearchQuery(params: ParamMap): SearchQuery {
    const raw = params.get('type');
    const type = raw === 'movie' || raw === 'tv' || raw === 'person' || raw === 'multi' ? raw : 'all';
    const page = Number(params.get('page'));
    const year = params.get('year') ?? '';
    return {
        q: params.get('q')?.trim() ?? '',
        type,
        page: type !== 'all' && Number.isSafeInteger(page) && page > 0 ? page : 1,
        year: (type === 'movie' || type === 'tv') && /^[1-9]\d{3}$/.test(year) ? Number(year) : undefined,
    };
}

export interface SearchPage<T> {
    page: number;
    total_pages: number;
    total_results: number;
    results: T[];
}

export interface SearchTracklist {
    id: number;
    name: string;
    status: TracklistStatusEnum;
    season: number | null;
    part: number | null;
    watchedEpisodes?: number;
}

interface TitleResult {
    adult?: boolean;
    genres: string[];
    tracklists: SearchTracklist[];
    id: number;
    poster_path?: string | null;
    backdrop_path?: string | null;
    original_language?: string;
    overview?: string;
    vote_average?: number;
    vote_count?: number;
}

export interface MovieResult extends TitleResult {
    title: string;
    original_title?: string;
    release_date?: string;
}

export interface TvResult extends TitleResult {
    name: string;
    original_name?: string;
    first_air_date?: string;
    origin_country?: string[];
}

export interface PersonResult {
    adult?: boolean;
    id: number;
    name: string;
    original_name?: string;
    profile_path?: string | null;
    known_for_department?: string;
    known_for?: { title?: string; name?: string; adult?: boolean }[];
}

export type MixedResult = (MovieResult & {media_type:'movie'}) | (TvResult & {media_type:'tv'})
    | (PersonResult & {media_type:'person'});

export interface SearchHit {
    kind?: HitKind;
    adult: boolean;
    genres: string[];
    tracklists: SearchTracklist[];
    id: number;
    title: string;
    original?: string;
    image?: string | null;
    backdrop?: string | null;
    year?: string;
    language?: string;
    overview?: string;
    rating?: number;
    votes?: number;
    department?: string;
}

export function titleHit(item: MovieResult | TvResult): SearchHit {
    const movie = 'title' in item;
    return {
        id: item.id,
        adult: item.adult === true,
        genres: item.genres,
        tracklists: item.tracklists,
        title: movie ? item.title : item.name,
        original: movie ? item.original_title : item.original_name,
        year: (movie ? item.release_date : item.first_air_date)?.slice(0, 4),
        image: item.poster_path,
        backdrop: item.backdrop_path,
        language: item.original_language?.toLowerCase(),
        rating: item.vote_count ? item.vote_average : undefined,
        votes: item.vote_count,
        overview: item.overview,
    };
}

const departments: Record<string, string> = {
    Acting: 'Schauspiel', Directing: 'Regie', Writing: 'Drehbuch', Production: 'Produktion',
    Camera: 'Kamera', Sound: 'Ton', Editing: 'Schnitt', Art: 'Ausstattung',
    'Visual Effects': 'Visuelle Effekte', 'Costume & Make-Up': 'Kostüm und Maske',
};

export function personHit(item: PersonResult, sfw = false): SearchHit {
    const works = item.known_for?.filter(work => !sfw || !work.adult).map(work => work.title || work.name).filter(Boolean).join(' · ');
    return {
        id: item.id,
        adult: item.adult === true,
        genres: [],
        tracklists: [],
        title: item.name,
        original: item.original_name,
        image: item.profile_path,
        department: departments[item.known_for_department ?? ''] ?? 'Person',
        overview: works ? 'Bekannt aus: ' + works : undefined,
    };
}
