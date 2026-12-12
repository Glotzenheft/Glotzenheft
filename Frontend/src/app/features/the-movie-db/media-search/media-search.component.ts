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
    imports: [RouterLink, InputTextModule, SearchResultsComponent],
    providers: [MediaSearchService],
    templateUrl: './media-search.component.html',
    styleUrl: './media-search.component.css',
})
export class MediaSearchComponent {
    private readonly router = inject(Router);
    private readonly route = inject(ActivatedRoute);
    private readonly results = viewChildren(SearchResultsComponent);
    readonly query = toSignal(this.route.queryParamMap.pipe(map(readSearchQuery)), { requireSync: true });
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
