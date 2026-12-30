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

import { afterNextRender, ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { PaginatorModule, PaginatorState } from '@openng/optimus-ui/paginator';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { SearchQuery, SearchView } from './media-search.model';

export const titleTabs = [
    { type: 'all', label: 'Filme & Serien' },
    { type: 'movie', label: 'Filme' },
    { type: 'tv', label: 'Serien' },
] as const;

export class ResultView {
    constructor(private readonly viewKey: string) {
        afterNextRender(() => {
            try {
                const saved = localStorage.getItem(viewKey);
                if (saved === 'compact' || saved === 'detailed') this.view.set(saved);
            } catch { /* Browser storage is optional. */ }
        });
    }

    setView(view: SearchView): void {
        this.view.set(view);
        try { localStorage.setItem(this.viewKey, view); } catch { /* Retain the current selection in memory. */ }
    }

    readonly view = signal<SearchView>('cards');
}

@Component({
    selector: 'app-results-toolbar',
    imports: [RouterLink, InputTextModule, PaginatorModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    styleUrl: './results-toolbar.component.css',
    template: `
    <div class="toolbar glass-surface">
        <nav aria-label="Suchbereich">
            @for (tab of tabs(); track tab.type) {
                <a routerLink="." [queryParams]="{ q: search().q || null, type: tab.type === 'all' ? null : tab.type }"
                   [attr.aria-current]="search().type === tab.type ? 'page' : null">{{ tab.label }}</a>
            }
        </nav>
        @if (totalPages() > 1 || (totalPages() === 1 && search().page > 1)) {
            <div class="activity-toolbar paging" role="group" aria-label="Ergebnisseiten">
                <p-paginator [first]="search().page - 1" [rows]="1" [totalRecords]="totalPages()"
                    [showJumpToPageDropdown]="true" [showPageLinks]="false" [showFirstLastIcon]="false"
                    appendTo="body" currentPageReportTemplate="{currentPage} / {totalPages}"
                    (onPageChange)="changePage($event)" />
            </div>
        }
        <div class="options">
            @if (search().q && (search().type === 'movie' || search().type === 'tv')) {
                <form (submit)="$event.preventDefault(); yearChange.emit(year.value)">
                    @let label = search().type === 'movie' ? 'Erscheinungsjahr' : 'Startjahr';
                    <input #year pInputText inputmode="numeric" pattern="[1-9][0-9]{3}" maxlength="4"
                           [attr.aria-label]="label" [placeholder]="label" [value]="search().year ?? ''" />
                    <button type="submit" title="Nach Jahr filtern" aria-label="Nach Jahr filtern"><i class="pi pi-filter"></i></button>
                    @if (search().year) {
                        <button type="button" aria-label="Jahresfilter entfernen" (click)="yearChange.emit('')"><i class="pi pi-times"></i></button>
                    }
                </form>
            }
            <div class="views" role="group" aria-label="Ergebnisansicht">
                @for (option of views; track option.value) {
                    <button type="button" [attr.aria-label]="option.label" [title]="option.label"
                            [attr.aria-pressed]="view() === option.value" (click)="viewChange.emit(option.value)">
                        <i class="pi" [class]="option.icon" aria-hidden="true"></i>
                    </button>
                }
            </div>
        </div>
    </div>
    `,
})
export class ResultsToolbarComponent {
    private readonly router = inject(Router);
    private readonly route = inject(ActivatedRoute);
    readonly totalPages = input.required<number>();
    readonly tabs = input.required<readonly { type: SearchQuery['type']; label: string }[]>();
    readonly search = input.required<SearchQuery>();
    readonly view = input.required<SearchView>();
    readonly yearChange = output<string>();
    readonly viewChange = output<SearchView>();
    readonly views = [
        { value: 'cards', label: 'Karten', icon: 'pi-th-large' },
        { value: 'compact', label: 'Kompakt', icon: 'pi-list' },
        { value: 'detailed', label: 'Ausführlich', icon: 'pi-bars' },
    ] as const;

    changePage(event: PaginatorState): void {
        if (event.page === undefined || event.page + 1 === this.search().page) return;
        void this.router.navigate([], {
            relativeTo: this.route, queryParamsHandling: 'merge', queryParams: { page: event.page + 1 },
        });
    }
}
