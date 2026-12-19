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

import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DialogService } from '@openng/optimus-ui/dynamicdialog';
import { Button } from '@openng/optimus-ui/button';
import { finalize, of, Subscription, switchMap, timer } from 'rxjs';
import { TracklistCardComponent } from '../../tracklist/components/tracklist-card/tracklist-card.component';
import { TracklistFormDialogService } from '../../tracklist/services/tracklist-form-dialog.service';
import { TracklistOverviewPage, TracklistService } from '../../tracklist/services/tracklist.service';
import { TracklistResponseDto } from '../../tracklist/models/response/tracklist-response.dto';
import { TracklistGridComponent } from '../tracklist-grid/tracklist-grid.component';
import { injectTracklistQuery, saveTracklistPreferences } from '../tracklist-query';
import { TracklistQuery } from '../../tracklist/models/request/tracklist-overview-request.dto';

@Component({
    selector: 'app-tracklist-overview',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Button, TracklistGridComponent, TracklistCardComponent],
    providers: [DialogService, TracklistFormDialogService],
    templateUrl: './tracklist-overview.component.html',
    styles: [
        `
            :host {
                display: block;
                min-width: 0;
                padding-bottom: 5rem;
            }
            h1 {
                margin: 0;
                font-size: 1.5rem;
            }
            .feedback {
                text-align: center;
                padding: 1rem;
            }
        `,
    ],
})
export class TracklistOverviewComponent {
    private readonly api = inject(TracklistService);
    private readonly forms = inject(TracklistFormDialogService);
    private readonly destroyRef = inject(DestroyRef);
    readonly criteria = injectTracklistQuery();
    readonly results = signal<TracklistOverviewPage>({ items: [], filtered: 0, total: 0 });
    readonly loading = signal(true);
    readonly failed = signal(false);
    readonly editing = signal(false);
    readonly editFailed = signal(false);
    private request?: Subscription;
    private nextPage = 1;

    constructor() {
        effect((onCleanup) => {
            const query = this.criteria();
            saveTracklistPreferences(query);
            this.reload(query, !!query.search);
            onCleanup(() => this.request?.unsubscribe());
        });
    }

    private reload(query: TracklistQuery, debounce = false): void {
        this.request?.unsubscribe();
        this.nextPage = 1;
        this.results.set({ items: [], filtered: 0, total: 0 });
        this.load(query, debounce);
    }

    showMore(): void {
        if (!this.loading()) this.load(this.criteria());
    }

    private load(query: TracklistQuery, debounce = false): void {
        this.loading.set(true);
        this.failed.set(false);
        this.request = (debounce ? timer(250) : of(0))
            .pipe(
                switchMap(() => this.api.getOverview(query, this.nextPage)),
                finalize(() => this.loading.set(false)),
            )
            .subscribe({
                next: (page) => {
                    this.nextPage++;
                    this.results.update((previous) => ({
                        ...page,
                        items: [...previous.items, ...page.items],
                    }));
                },
                error: () => this.failed.set(true),
            });
    }

    updateTags(updated: TracklistResponseDto): void {
        const query = this.criteria();
        const tagFilters = [...query.features, ...query.exclude].some(
            (value) => value === 'tags' || value === 'multipleTags',
        );
        if (tagFilters || query.sortBy === 'tagCount' || query.sortBy === 'updatedAt') {
            this.reload(query);
            return;
        }
        this.results.update((page) => ({
            ...page,
            items: page.items.map((row) => (row.id === updated.id ? { ...row, tags: updated.tags } : row)),
        }));
    }

    edit(id: number): void {
        if (this.editing()) return;
        this.editing.set(true);
        this.editFailed.set(false);
        this.api
            .getTracklist(id)
            .pipe(
                switchMap((tracklist) => this.forms.open({ mode: 'edit', tracklist })),
                takeUntilDestroyed(this.destroyRef),
                finalize(() => this.editing.set(false)),
            )
            .subscribe({
                next: (result) => {
                    if (result) this.reload(this.criteria());
                },
                error: () => this.editFailed.set(true),
            });
    }
}
