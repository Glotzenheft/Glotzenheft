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

import { FeatureNoticeComponent } from '../../../shared/feature-notice.component';
import { FeatureAccess } from '../../../core/auth/feature-access';
import { afterNextRender, ChangeDetectionStrategy, Component, computed, inject, signal, viewChildren } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { map } from 'rxjs';
import { readSearchQuery, SearchType, SearchView } from './media-search.model';
import { MediaSearchService } from './media-search.service';
import { SearchResultsComponent } from './search-results.component';

const viewKey = 'glotzenheft.search.view.v1';

@Component({
    selector: 'app-media-search',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FeatureNoticeComponent, RouterLink, InputTextModule, SearchResultsComponent],
    providers: [MediaSearchService],
    templateUrl: './media-search.component.html',
    styleUrl: './media-search.component.css',
})
export class MediaSearchComponent {
    readonly access = inject(FeatureAccess);
    private readonly router = inject(Router);
    private readonly route = inject(ActivatedRoute);
    private readonly results = viewChildren(SearchResultsComponent);
    readonly keys = {multi:'search.multi', all:'search.multi', movie:'search.movies', tv:'search.series', person:'search.people'} as const;
    private readonly requested = toSignal(this.route.queryParamMap.pipe(map(readSearchQuery)), { requireSync: true });
    readonly query = computed(() => {
        const query = this.requested();
        if (query.type !== 'all') return query;
        if (this.access.allowed('search.multi')) {
            return this.access.allowed('search.movies') && this.access.allowed('search.series')
                ? query : {...query,type:'multi' as const};
        }
        const fallback = this.tabs.find(tab => this.access.allowed(this.keys[tab.type]));
        return fallback ? {...query, type:fallback.type} : query;
    });
    readonly groups = computed<SearchType[]>(() => {
        const query = this.query();
        if (query.type !== 'all') return [query.type];

        const groups = this.results().filter(group => group.query() === query);
        const movies = groups.find(group => group.type() === 'movie')?.page;
        const series = groups.find(group => group.type() === 'tv')?.page;
        if (movies?.hasValue() && movies.value().results.length === 0 &&
            series?.hasValue() && series.value().results.length > 0) {
            return ['tv', 'movie'];
        }
        return ['movie', 'tv'];
    });
    readonly tabs = [
        { type: 'all', label: 'Filme & Serien' },
        { type: 'movie', label: 'Filme' },
        { type: 'tv', label: 'Serien' },
        { type: 'person', label: 'Personen' },
        { type: 'multi', label: 'Alle Treffer' },
    ] as const;
    readonly views = [
        { value: 'cards', label: 'Karten', icon: 'pi-th-large' },
        { value: 'compact', label: 'Kompakt', icon: 'pi-list' },
        { value: 'detailed', label: 'Ausführlich', icon: 'pi-bars' },
    ] as const;
    readonly view = signal<SearchView>('cards');

    constructor() {
        afterNextRender(() => {
            try {
                const saved = localStorage.getItem(viewKey);
                if (saved === 'compact' || saved === 'detailed') this.view.set(saved);
            } catch { /* Browser storage is optional. */ }
        });
    }

    submit(event: Event, value: string) {
        event.preventDefault();
        const q = value.trim();
        const type = this.query().type;
        if (q) void this.router.navigate([], {relativeTo:this.route,queryParams:{q,type:type === 'all' ? null : type}});
    }

    setView(view: SearchView): void {
        this.view.set(view);
        try { localStorage.setItem(viewKey, view); } catch { /* Retain the current selection in memory. */ }
    }

    filter(event: Event, year: string): void {
        event.preventDefault();
        const { q, type } = this.query();
        void this.router.navigate([], { relativeTo: this.route, queryParams: { q, type, year: year || null } });
    }
}
