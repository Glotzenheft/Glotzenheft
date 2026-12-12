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

    search(type: SearchType, query: SearchQuery): Observable<SearchPage<SearchHit>> {
        if (this.term !== query.q) {
            this.term = query.q;
            this.previews.clear();
        }
        const preview = query.page === 1 && !query.year;
        const cached = preview && this.previews.get(type);
        if (cached) return of(cached);

        let params = new HttpParams({ fromObject: {
            q: query.q, page: query.page, language: 'de-DE', include_adult: true,
        } });
        if (query.year && type !== 'person') {
            params = params.set(type === 'movie' ? 'primary_release_year' : 'first_air_date_year', query.year);
        }
        const url = type === 'person' ? '/api/search/person' : '/api/search/personal/' + type;
        const page = type === 'person'
            ? this.http.get<SearchPage<PersonResult>>(url, { params }).pipe(
                map(data => ({ ...data, results: data.results.map(personHit) })))
            : this.http.get<SearchPage<MovieResult | TvResult>>(url, { params }).pipe(
                map(data => ({ ...data, results: data.results.map(titleHit) })));

        return page.pipe(tap(data => {
            if (preview && this.term === query.q) this.previews.set(type, data);
        }));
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
