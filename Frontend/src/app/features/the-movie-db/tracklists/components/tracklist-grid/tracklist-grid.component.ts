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

import { FeatureAccess } from '../../../../../core/auth/feature-access';
import {
    afterRenderEffect,
    ChangeDetectorRef,
    ChangeDetectionStrategy,
    Component,
    computed,
    ElementRef,
    inject,
    input,
    linkedSignal,
    output,
    signal,
    viewChild,
} from '@angular/core';
import { ActiveFiltersComponent } from '../../../../../shared/components/active-filters/active-filters.component';
import { ActivatedRoute, Router } from '@angular/router';
import { NgTemplateOutlet } from '@angular/common';
import { Dialog } from '@openng/optimus-ui/dialog';
import { SelectButton } from '@openng/optimus-ui/selectbutton';
import { TracklistViewPreferences } from '../tracklist-view-preferences';
import { FormsModule } from '@angular/forms';
import { SelectModule } from '@openng/optimus-ui/select';
import { TracklistFilterDialogComponent } from '../tracklist-filter-dialog/tracklist-filter-dialog.component';
import { filterOptions, filterParams, FilterSelection, selectionFromQuery } from '../tracklist-filters';
import { sortOptions } from '../tracklist-query';
import { TracklistQuery } from '../../tracklist/models/request/tracklist-overview-request.dto';

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'app-tracklist-grid',
    imports: [ActiveFiltersComponent, FormsModule, SelectModule, SelectButton, Dialog, NgTemplateOutlet, TracklistFilterDialogComponent],
    providers: [TracklistViewPreferences],
    templateUrl: './tracklist-grid.component.html',
    styleUrl: './tracklist-grid.component.css',
})
export class TracklistGridComponent {
    readonly access = inject(FeatureAccess);
    readonly criteria = input.required<TracklistQuery>();
    readonly total = input.required<number>();
    readonly filtered = input.required<number>();
    readonly visible = input.required<number>();
    readonly loading = input(false);
    readonly failed = input(false);
    readonly showMore = output<void>();

    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);
    private readonly changes = inject(ChangeDetectorRef);
    readonly searchQuery = computed(() => this.criteria().search);
    readonly searchDraft = linkedSignal(this.searchQuery);
    readonly searching = linkedSignal<string, boolean>({
        source: this.searchQuery,
        computation: (search, previous) => !!search || !!previous?.value,
    });
    readonly sortOptions = computed(() => this.access.allowed('tags.read')
        ? sortOptions : sortOptions.filter(option => option.value !== 'tagCount'));
    readonly preferences = inject(TracklistViewPreferences);
    readonly viewOpen = signal(false);
    readonly filterOpen = signal(false);
    readonly selection = computed(() => selectionFromQuery(this.criteria()));
    readonly activeFilters = computed(() => {
        const selected = this.selection();
        return filterOptions
            .filter((option) => selected.has(option.value))
            .map((option) => ({ ...option, excluded: selected.get(option.value) === 'exclude' }));
    });

    apply(selection: FilterSelection): void {
        this.filterOpen.set(false);
        this.update(filterParams(selection));
    }

    removeFilter(value: string): void {
        const next = new Map(this.selection());
        next.delete(value);
        this.apply(next);
    }

    resetFilters(): void {
        this.searchDraft.set('');
        this.searching.set(false);
        this.update({ search: null, ...filterParams(new Map()) });
    }

    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly toolbar = viewChild.required<ElementRef<HTMLElement>>('toolbar');
    private readonly searchField = viewChild.required<ElementRef<HTMLElement>>('searchField');
    private readonly viewSlot = viewChild.required<ElementRef<HTMLElement>>('viewSlot');
    private readonly desktopView = viewChild.required<ElementRef<HTMLElement>>('desktopView');
    private readonly moreButton = viewChild<ElementRef<HTMLButtonElement>>('moreButton');

    constructor() {
        afterRenderEffect(onCleanup => {
            const slot = this.viewSlot().nativeElement;
            const options = this.desktopView().nativeElement;
            const field = this.searchField().nativeElement;
            const toolbar = this.toolbar().nativeElement;
            const left = toolbar.querySelector<HTMLElement>('.toolbar-left')!;
            const observer = new ResizeObserver(() => {
                // Both the unused space after the count and the field above its flex basis
                // are available when restoring the full controls.
                const controls = left.querySelectorAll<HTMLElement>(':scope > :not([hidden])');
                const gap = controls.length
                    ? left.getBoundingClientRect().right - controls[controls.length - 1].getBoundingClientRect().right
                    : left.getBoundingClientRect().width;
                const base = parseFloat(getComputedStyle(field).flexBasis);
                const spare = gap + (field.hidden ? 0 : Math.max(0, field.getBoundingClientRect().width - base));
                const fits = options.getBoundingClientRect().width <= slot.getBoundingClientRect().width + spare;
                slot.classList.toggle('compact', !fits);
            });
            // Only observe elements whose width does not depend on the compact state.
            observer.observe(toolbar);
            observer.observe(options);
            toolbar.querySelectorAll('.search-opener, .tracklist-count, .filter-toggle')
                .forEach(element => observer.observe(element));
            onCleanup(() => observer.disconnect());
        });

        let initialRender = true;
        afterRenderEffect(() => {
            this.criteria();
            const host = this.host.nativeElement;
            if (!initialRender && host.getBoundingClientRect().top < 0) {
                host.scrollIntoView({ block: 'start', behavior: 'instant' });
            }
            initialRender = false;
        });

        afterRenderEffect((onCleanup) => {
            const button = this.moreButton()?.nativeElement;
            if (!button || typeof IntersectionObserver === 'undefined') return;

            const observer = new IntersectionObserver(
                (entries) => {
                    if (entries.at(-1)?.isIntersecting) this.showMore.emit();
                },
                { root: button.closest('.content'), rootMargin: '0px 0px 600px' },
            );
            observer.observe(button);
            onCleanup(() => {
                observer.takeRecords();
                observer.disconnect();
            });
        });
    }

    update(queryParams: Record<string, string | null>): void {
        void this.router.navigate([], {
            relativeTo: this.route,
            replaceUrl: 'search' in queryParams,
            queryParams,
            queryParamsHandling: 'merge',
        });
    }

    submitSearch(input: HTMLInputElement, event?: Event): void {
        if (event instanceof KeyboardEvent && event.isComposing) return;
        event?.preventDefault();
        const search = input.value.trim();
        input.blur();
        this.searchDraft.set(search);
        if (search !== this.searchQuery()) this.update({ search: search || null });
    }

    toggleSearch(open: boolean, focusTarget: HTMLElement): void {
        if (!open) {
            this.searchDraft.set('');
            if (this.searchQuery()) this.update({ search: null });
        }
        this.searching.set(open);
        this.changes.detectChanges();
        focusTarget.focus({ preventScroll: true });
    }
}
