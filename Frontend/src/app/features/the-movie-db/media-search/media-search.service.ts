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

import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, of, tap } from 'rxjs';
import {
    MovieResult, PersonResult, personHit, SearchHit, SearchPage, SearchQuery, SearchType, titleHit, TvResult,
} from './media-search.model';

@Injectable()
export class MediaSearchService {
    private readonly http = inject(HttpClient);
    // Keep only the unfiltered first pages for the current search while this route is open.
    private readonly previews = new Map<SearchType, SearchPage<SearchHit>>();
    private term = '';
    private includeAdult = false;
    private sfw = false;

    search(type: SearchType, query: SearchQuery, includeAdult: boolean, sfw: boolean): Observable<SearchPage<SearchHit>> {
        if (this.term !== query.q || this.includeAdult !== includeAdult || this.sfw !== sfw) {
            this.sfw = sfw;
            this.includeAdult = includeAdult;
            this.term = query.q;
            this.previews.clear();
        }
        const preview = query.page === 1 && !query.year;
        const cached = preview && this.previews.get(type);
        if (cached) return of(cached);

        let params = new HttpParams({ fromObject: {
            q: query.q, page: query.page, language: 'de-DE', include_adult: includeAdult,
        } });
        if (query.year && type !== 'person') {
            params = params.set(type === 'movie' ? 'primary_release_year' : 'first_air_date_year', query.year);
        }
        const url = type === 'person' ? '/api/search/person' : '/api/search/personal/' + type;
        const page = type === 'person'
            ? this.http.get<SearchPage<PersonResult>>(url, { params }).pipe(
                map(data => ({ ...data, results: data.results.map(item => personHit(item, sfw)) })))
            : this.http.get<SearchPage<MovieResult | TvResult>>(url, { params }).pipe(
                map(data => ({ ...data, results: data.results.map(titleHit) })));

        return page.pipe(
            map(data => sfw ? { ...data, results: data.results.filter(hit => !hit.adult) } : data),
            tap(data => {
                if (preview && this.term === query.q && this.includeAdult === includeAdult && this.sfw === sfw) {
                    this.previews.set(type, data);
                }
            }),
        );
    }

    resolveMediaId(type: 'movie' | 'tv', id: number): Observable<number> {
        return this.http.get<{ media_id: number }>('/api/media', {
            params: { tmdb_id: id, media_type: type },
        }).pipe(map(({ media_id }) => {
            if (!media_id) throw new Error('Medium nicht gefunden.');
            return media_id;
        }));
    }
}
