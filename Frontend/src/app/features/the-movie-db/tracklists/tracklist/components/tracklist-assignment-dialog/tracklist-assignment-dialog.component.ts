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

import { FeatureAccess } from '../../../../../../core/auth/feature-access';
import { afterNextRender, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AssignmentChangesComponent } from '../../../components/assignment-changes/assignment-changes.component';
import { Button } from '@openng/optimus-ui/button';
import {
    DynamicDialogConfig,
} from '@openng/optimus-ui/dynamicdialog';
import { InputText } from '@openng/optimus-ui/inputtext';
import { PickList } from '@openng/optimus-ui/picklist';
import { EMPTY, Subject, catchError, of, switchMap, timer } from 'rxjs';
import { MediaTypePipe } from '../../../../../../shared/pipes/media-type/media-type.pipe';
import { TracklistCardResponseDto } from '../../models/response/tracklist-card-response.dto';
import { TracklistSearchResponseDto as Tracklist } from '../../models/response/tracklist-search-response.dto';
import { seasonLabel } from '../../utils/tracklist-season-label';
import { TracklistService } from '../../services/tracklist.service';

import { AssignmentSave } from '../../../../tags/tracklist-tag/services/assignment-save';

@Component({
    selector: 'app-tracklist-assignment-dialog',
    imports: [
        AssignmentChangesComponent,
        Button,
        InputText,
        PickList,
        MediaTypePipe,
    ],
    templateUrl: './tracklist-assignment-dialog.component.html',
    styleUrl: './tracklist-assignment-dialog.component.css',
})
export class TracklistAssignmentDialogComponent {
    readonly access = inject(FeatureAccess);
    get tooManyChanges() {
        return !this.access.allowed('tags.bulk') && this.added().length + this.removed().length > 1;
    }
    readonly assignment = new AssignmentSave();
    private readonly api = inject(TracklistService);
    private readonly picker = viewChild(PickList);
    private readonly existing: TracklistCardResponseDto[] =
        inject(DynamicDialogConfig).data.tracklists;
    private readonly original = new Map<number, Tracklist>(
        this.existing.map((item) => [
            item.id,
            {
                id: item.id,
                tracklistName: item.tracklistName,
                mediaName: item.mediaName,
                mediaOriginalName: item.mediaOriginalName,
                mediaType: item.mediaType,
                seasonNumber: item.mediaSeasonNumber,
                customSeasonNumber: item.tracklistSeasonCustomSeasonNumber,
                customPartNumber: item.tracklistSeasonCustomPartNumber,
            },
        ]),
    );
    readonly linked = signal(new Map(this.original));
    private readonly results = signal<Tracklist[]>([]);
    private readonly requests = new Subject<{
        query: string;
        page: number;
        delay: number;
    }>();
    readonly searchText = signal('');
    readonly query = computed(() => this.searchText().trim());
    readonly filter = signal('');
    readonly loading = signal(false);
    readonly failed = signal(false);
    readonly more = signal(false);
    readonly showOriginal = signal(false);
    readonly seasonLabel = seasonLabel;
    readonly descending = signal(false);
    private readonly collator = new Intl.Collator('de', {
        numeric: true,
        sensitivity: 'base',
    });
    private page = 0;

    toggleSort(): void {
        this.descending.update((value) => !value);
    }

    private sorted(rows: Tracklist[]): Tracklist[] {
        const direction = this.descending() ? -1 : 1;
        return rows.sort(
            (a, b) =>
                direction *
                this.collator.compare(a.tracklistName, b.tracklistName),
        );
    }

    // PickList mutates both arrays. Keep the full set of links separate from these views.
    readonly source = computed(() => {
        const items = this.query()
            ? this.results()
            : [...this.original.values()];
        const linked = this.linked();
        return this.sorted(items.filter((item) => !linked.has(item.id)));
    });
    readonly target = computed(() => {
        const term = this.filter().trim().toLowerCase();
        return this.sorted(
            [...this.linked().values()].filter(
                (item) =>
                    !term ||
                    [
                        item.tracklistName,
                        item.mediaName,
                        item.mediaOriginalName,
                    ].some((name) => name?.toLowerCase().includes(term)),
            ),
        );
    });
    readonly added = computed(() =>
        [...this.linked().values()].filter(
            (item) => !this.original.has(item.id),
        ),
    );
    readonly removed = computed(() =>
        [...this.original.values()].filter(
            (item) => !this.linked().has(item.id),
        ),
    );
    readonly changes = computed(() => ({
        added: this.added().map((item) => item.id),
        removed: this.removed().map((item) => item.id),
    }));

    private readonly searchBox = viewChild<ElementRef<HTMLInputElement>>('searchBox');

    constructor() {
        afterNextRender(() => this.searchBox()?.nativeElement.focus());
        this.requests
            .pipe(
                switchMap(({ query, page, delay }) => {
                    if (query.length < 2) return EMPTY;
                    return (delay ? timer(delay) : of(0)).pipe(
                        switchMap(() => this.api.search(query, page)),
                        catchError(() => {
                            this.failed.set(true);
                            this.loading.set(false);
                            return EMPTY;
                        }),
                    );
                }),
                takeUntilDestroyed(),
            )
            .subscribe((response) => {
                this.page = response.page;
                this.more.set(response.page < response.total_pages);
                const items = new Map(
                    this.results().map((item) => [item.id, item]),
                );
                for (const item of response.results) items.set(item.id, item);
                this.results.set([...items.values()]);
                this.loading.set(false);
            });
    }

    search(value: string): void {
        const query = value.trim();
        const previous = this.query();
        this.searchText.set(value);
        if (query === previous) return;
        const picker = this.picker();
        if (picker) picker.selectedItemsSource = [];
        this.results.set([]);
        this.page = 0;
        this.more.set(false);
        this.loadPage(400);
    }

    loadPage(delay = 0): void {
        this.failed.set(false);
        this.loading.set(this.query().length >= 2);
        this.requests.next({ query: this.query(), page: this.page + 1, delay });
    }

    filterLinked(value: string): void {
        const picker = this.picker();
        if (picker) picker.selectedItemsTarget = [];
        this.filter.set(value);
    }

    move(items: Tracklist[], link: boolean): void {
        const next = new Map(this.linked());
        for (const item of items) {
            if (link) next.set(item.id, item);
            else next.delete(item.id);
        }
        this.linked.set(next);
    }
}
