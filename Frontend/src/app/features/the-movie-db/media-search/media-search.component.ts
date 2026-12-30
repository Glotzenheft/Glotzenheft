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
import { ChangeDetectionStrategy, Component, computed, inject, viewChildren } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import { readSearchQuery, SearchType } from './media-search.model';
import { MediaSearchService } from './media-search.service';
import { ResultView, ResultsToolbarComponent, titleTabs } from './results-toolbar.component';
import { SearchResultsComponent } from './search-results.component';

const viewKey = 'glotzenheft.search.view.v1';

@Component({
    selector: 'app-media-search',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FeatureNoticeComponent, ResultsToolbarComponent, SearchResultsComponent],
    providers: [MediaSearchService],
    templateUrl: './media-search.component.html',
    styleUrl: './media-search.component.css',
})
export class MediaSearchComponent extends ResultView {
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
    readonly totalPages = computed(() => this.query().type === 'all' ? 0 : this.results()[0]?.totalPages() ?? 0);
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
        ...titleTabs,
        { type: 'person', label: 'Personen' },
        { type: 'multi', label: 'Multi-Suche' },
    ] as const;
    readonly visibleTabs = computed(() => this.tabs.filter(tab =>
        this.access.visible(this.keys[tab.type]) &&
        (tab.type !== 'all' || (this.access.allowed('search.movies') && this.access.allowed('search.series')))
    ));

    constructor() { super(viewKey); }

    filter(year: string): void {
        const { q, type } = this.query();
        void this.router.navigate([], { relativeTo: this.route, queryParams: { q, type, year: year || null } });
    }
}
