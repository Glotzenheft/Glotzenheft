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

import { ChangeDetectionStrategy, Component, computed, inject, input, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { RecommendationSource, SearchQuery } from './media-search.model';
import { MediaSearchService } from './media-search.service';
import { ResultsToolbarComponent, ResultView, titleTabs } from './results-toolbar.component';
import { SearchResultsComponent } from './search-results.component';

@Component({
    selector: 'app-api-recommendation',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ResultsToolbarComponent, SearchResultsComponent],
    providers: [MediaSearchService],
    template: `
        <app-results-toolbar [tabs]="tabs" [totalPages]="results()?.totalPages() ?? 0" [search]="query()" [view]="view()" (viewChange)="setView($event)" />
        <app-search-results [recommendation]="source()" [query]="query()" [type]="kind()" [view]="view()" />
    `,
    styles: ':host { display: block; min-width: 0; container-type: inline-size; }',
})
export class ApiRecommendationComponent extends ResultView {
    readonly inpTmdbId = input.required<number>();
    readonly inpIsMovie = input.required<boolean>();
    readonly tabs = titleTabs;
    readonly results = viewChild(SearchResultsComponent);
    private readonly params = toSignal(inject(ActivatedRoute).queryParamMap, { requireSync: true });
    readonly source = computed<RecommendationSource>(() => ({
        type: this.inpIsMovie() ? 'movie' : 'tv', id: this.inpTmdbId(),
    }));
    readonly kind = computed(() => {
        const type = this.params().get('type');
        return type === 'movie' || type === 'tv' ? type : 'multi';
    });
    readonly query = computed<SearchQuery>(() => {
        const page = Number(this.params().get('page'));
        const type = this.kind();
        return { q: '', type: type === 'multi' ? 'all' : type,
            page: Number.isSafeInteger(page) && page > 0 ? page : 1 };
    });

    constructor() { super('glotzenheft.recommendations.view.v1'); }
}
