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

import { ChangeDetectionStrategy, Component, computed, effect, inject, input, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Button } from '@openng/optimus-ui/button';
import { Paginator, PaginatorState } from '@openng/optimus-ui/paginator';
import { SelectButton } from '@openng/optimus-ui/selectbutton';
import { TracklistActivityTableComponent } from './components/tracklist-activity-table/tracklist-activity-table.component';
import { EventFilter, tracklistEvents } from './models/tracklist-activity';
import { TracklistActivityService } from './services/tracklist-activity.service';

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'app-tracklist-activity',
    imports: [FormsModule, Button, Paginator, SelectButton, TracklistActivityTableComponent],
    templateUrl: './tracklist-activity.component.html',
    styleUrl: './tracklist-activity.component.css',
})
export class TracklistActivityComponent {
    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);
    private readonly activities = inject(TracklistActivityService);
    readonly eventType = input<string>();

    protected readonly options = [
        { label: 'Alle', value: 'all' },
        { label: tracklistEvents.started.label, value: 'started' },
        { label: tracklistEvents.completed.label, value: 'completed' },
        { label: tracklistEvents.dropped.label, value: 'dropped' },
    ] satisfies { label: string; value: EventFilter }[];

    protected readonly selected = computed(() =>
        this.options.find(option => option.value === this.eventType())?.value ?? 'all',
    );
    protected readonly pageSizes = [10, 25, 50, 100, 250, 500];
    protected readonly rows = signal(50);
    protected readonly pageNumber = linkedSignal({ source: this.selected, computation: () => 1 });
    protected readonly page = rxResource({
        params: () => {
            const event = this.selected();
            return {
                user_activity_page: this.pageNumber(),
                items_per_page: this.rows(),
                ...(event !== 'all' && { event_type: event }),
            };
        },
        stream: ({ params }) => this.activities.getPage(params),
    });

    constructor() {
        effect(() => {
            if (!this.page.hasValue()) return;
            const result = this.page.value();
            const last = Math.max(1, result.total_pages);
            if (result.page > last) this.pageNumber.set(last);
        });
    }

    protected select(event: EventFilter): void {
        void this.router.navigate([], {
            relativeTo: this.route,
            queryParams: { eventType: event === 'all' ? null : event },
            queryParamsHandling: 'merge',
        });
    }

    protected changePage(event: PaginatorState): void {
        if (event.rows !== undefined && event.rows !== this.rows()) {
            this.rows.set(event.rows);
            this.pageNumber.set(1);
        } else {
            this.pageNumber.set((event.page ?? 0) + 1);
        }
    }
}
