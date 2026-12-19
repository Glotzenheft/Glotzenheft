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
    viewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Button } from '@openng/optimus-ui/button';
import { SelectModule } from '@openng/optimus-ui/select';
import { MultiSelect } from '@openng/optimus-ui/multiselect';
import { MediaType } from '../../../media/models/enums/media-type.enum';
import { TracklistStatusEnum } from '../../tracklist/models/enums/tracklist-status.enum';
import { TRACKLIST_STATUS_LABELS_DE } from '../../tracklist/models/constants/tracklist-status.constants';
import { scores, sortOptions } from '../tracklist-query';
import { TracklistQuery } from '../../tracklist/models/request/tracklist-overview-request.dto';

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'app-tracklist-grid',
    imports: [FormsModule, Button, SelectModule, MultiSelect],
    templateUrl: './tracklist-grid.component.html',
    styleUrl: './tracklist-grid.component.css',
})
export class TracklistGridComponent {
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
    readonly searching = linkedSignal<string, boolean>({
        source: this.searchQuery,
        computation: (search, previous) => !!search || !!previous?.value,
    });
    readonly sortOptions = sortOptions;
    readonly scores = scores;
    readonly selectedFilters = computed(() => {
        const { mediaType, status, rating } = this.criteria();
        return [...mediaType, ...status, ...rating];
    });

    readonly filterPassThrough = {
        hiddenInput: { readonly: true, inputmode: 'none' },
        list: { class: 'tag-tracklist-filters' },
    };

    public groupedFilters = [
        {
            label: 'Status',
            items: Object.values(TracklistStatusEnum).map((status) => ({
                label: TRACKLIST_STATUS_LABELS_DE[status],
                value: status,
            })),
        },
        {
            label: 'Medientyp',
            items: [
                { label: 'Film', value: MediaType.MOVIE },
                { label: 'Serie', value: MediaType.TV_SHOW },
            ],
        },
        {
            label: 'Bewertung',
            items: [
                { label: 'Bewertet', value: 'rated' },
                { label: 'Nicht bewertet', value: 'unrated' },
            ],
        },
        {
            label: 'Sterne',
            items: this.scores.map((value) => ({ label: value + ' ★', value })),
        },
    ];

    readonly activeFilters = computed(() => {
        const selected = this.selectedFilters();
        return this.groupedFilters.flatMap((group) =>
            group.items.filter((item) => selected.includes(item.value)),
        );
    });

    removeFilter(value: string): void {
        this.onFilterChange(this.selectedFilters().filter((item) => item !== value));
    }

    resetFilters(): void {
        this.searching.set(false);
        this.update({ search: null, status: null, mediaType: null, rating: null });
    }

    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly moreButton = viewChild<ElementRef<HTMLButtonElement>>('moreButton');

    constructor() {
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

    public onFilterChange(values: string[]): void {
        const types = values.filter((v) => Object.values(MediaType).includes(v as MediaType)) as MediaType[];
        const statuses = values.filter((v) =>
            Object.values(TracklistStatusEnum).includes(v as TracklistStatusEnum),
        ) as TracklistStatusEnum[];
        const ratings: string[] = values.filter((v) => v === 'unrated');
        const scores = values.filter((v) => this.scores.includes(v));
        // A newly selected score replaces "Bewertet" and vice versa.
        if (values.includes('rated') && (!scores.length || !this.criteria().rating.includes('rated'))) {
            ratings.push('rated');
        } else {
            ratings.push(...scores);
        }

        this.update({
            mediaType: types.join(',') || null,
            status: statuses.join(',') || null,
            rating: ratings.join(',') || null,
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

    toggleSearch(open: boolean, focusTarget: HTMLElement): void {
        if (!open && this.searchQuery()) this.update({ search: null });
        this.searching.set(open);
        this.changes.detectChanges();
        focusTarget.focus({ preventScroll: true });
    }
}
