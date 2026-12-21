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

import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Params, Router } from '@angular/router';
import { Button } from '@openng/optimus-ui/button';
import { ActiveFilter, ActiveFiltersComponent } from '../../../../shared/components/active-filters/active-filters.component';
import { ActivitySearchComponent } from '../shared/components/activity-search/activity-search.component';
import { TracklistViewPreferences } from '../../tracklists/components/tracklist-view-preferences';
import { MediaType } from '../../media/models/enums/media-type.enum';
import { parseTracklistDate } from '../../tracklists/tracklist/utils/tracklist-form.utils';
import { ActivityFilters, TracklistActivityOptionsComponent } from './components/tracklist-activity-options/tracklist-activity-options.component';
import { Paginator, PaginatorState } from '@openng/optimus-ui/paginator';
import { Select } from '@openng/optimus-ui/select';
import { TracklistActivityTableComponent } from './components/tracklist-activity-table/tracklist-activity-table.component';
import { EventFilter, tracklistEvents } from './models/tracklist-activity';
import { TracklistActivityStateService } from './services/tracklist-activity-state.service';
import { ActivityCache } from '../shared/activity-cache';
import { TracklistActivityService } from './services/tracklist-activity.service';

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'app-tracklist-activity',
    providers: [TracklistViewPreferences],
    imports: [ActiveFiltersComponent, FormsModule, Button, ActivitySearchComponent, Paginator, Select, TracklistActivityTableComponent, TracklistActivityOptionsComponent],
    templateUrl: './tracklist-activity.component.html',
    styleUrl: './tracklist-activity.component.css',
})
export class TracklistActivityComponent {
    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);
    private readonly cache = inject(ActivityCache, { optional: true });
    private readonly activities = inject(TracklistActivityService);
    private readonly params = toSignal(this.route.queryParamMap, { requireSync: true });
    protected readonly search = computed(() => this.params().get('search')?.trim() ?? '');
    protected readonly view = inject(TracklistActivityStateService).view;
    protected readonly ascending = computed(() => this.params().get('sort') === 'asc');
    protected readonly filters = computed<ActivityFilters>(() => {
        const params = this.params();
        const media = params.get('mediaType');
        const rewatch = params.get('rewatch');
        const from = params.get('from');
        const to = params.get('to');
        return {
            ...((media === MediaType.TV_SHOW || media === MediaType.MOVIE) && { media_type: media }),
            ...((rewatch === 'true' || rewatch === 'false') && { is_rewatching: rewatch === 'true' }),
            ...(from?.length === 10 && parseTracklistDate(from) && { date_from: from }),
            ...(to?.length === 10 && parseTracklistDate(to) && { date_to: to }),
        };
    });

    protected readonly options = [
        { label: 'Alle', icon: 'pi-history', value: 'all' },
        { ...tracklistEvents.started, value: 'started' },
        { ...tracklistEvents.completed, value: 'completed' },
        { ...tracklistEvents.dropped, value: 'dropped' },
    ] satisfies { label: string; icon: string; value: EventFilter }[];

    protected readonly selected = computed(() =>
        this.options.find(option => option.value === this.params().get('eventType'))?.value ?? 'all',
    );
    protected readonly activeFilters = computed(() => {
        const filters: ActiveFilter[] = [];
        const event = this.selected();
        const { media_type, is_rewatching, date_from, date_to } = this.filters();
        if (event !== 'all') filters.push({ value: 'eventType', label: tracklistEvents[event].label });
        if (media_type) filters.push({ value: 'mediaType', label: media_type === MediaType.MOVIE ? 'Filme' : 'Serien' });
        if (is_rewatching !== undefined) filters.push({ value: 'rewatch', label: is_rewatching ? 'Rewatch' : 'Erstansicht' });
        if (date_from) filters.push({ value: 'from', label: 'Von ' + date_from.split('-').reverse().join('.') });
        if (date_to) filters.push({ value: 'to', label: 'Bis ' + date_to.split('-').reverse().join('.') });
        return filters;
    });

    protected readonly pageSizes = [10, 25, 50, 100, 250, 500];
    protected readonly rows = computed(() => {
        const size = Number(this.params().get('rows'));
        return this.pageSizes.includes(size) ? size : 50;
    });
    private readonly criteria = computed(() => {
        const event = this.selected();
        return {
            ...this.filters(),
            ...(this.search() && { search: this.search() }),
            ...(event !== 'all' && { event_type: event }),
            sort_order: this.ascending() ? 'asc' as const : 'desc' as const,
        };
    });
    protected readonly pageNumber = computed(() => {
        const page = Number(this.params().get('page'));
        return Number.isSafeInteger(page) && page > 0 ? page : 1;
    });
    protected readonly page = rxResource({
        params: () => ({
            revision: this.cache?.revision(),
            query: {
                ...this.criteria(),
                user_activity_page: this.pageNumber(),
                items_per_page: this.rows(),
            },
        }),
        stream: ({ params: { query } }) => {
            const request = this.activities.getPage(query);
            return this.cache?.tracklists.get(query, request) ?? request;
        },
    });

    constructor() {
        effect(() => {
            if (!this.page.hasValue()) return;
            const result = this.page.value();
            const last = Math.max(1, result.total_pages);
            if (result.page > last) this.update({ page: last }, true);
        });
    }

    protected applyFilters(filters: ActivityFilters): void {
        this.update({
            mediaType: filters.media_type ?? null,
            rewatch: filters.is_rewatching ?? null,
            from: filters.date_from ?? null,
            to: filters.date_to ?? null,
        });
    }

    protected removeFilter(key: string): void {
        this.update({ [key]: null });
    }

    protected resetFilters(): void {
        this.update({ eventType: null, mediaType: null, rewatch: null, from: null, to: null, search: null });
    }

    protected submitSearch(text: string): void {
        this.update({ search: text || null }, true);
    }

    protected update(queryParams: Params, replaceUrl = false): void {
        void this.router.navigate([], {
            relativeTo: this.route,
            queryParams: { page: null, ...queryParams },
            replaceUrl,
            queryParamsHandling: 'merge',
        });
    }

    protected changePage(event: PaginatorState): void {
        if (event.rows !== undefined && event.rows !== this.rows()) {
            this.update({ rows: event.rows === 50 ? null : event.rows });
        } else {
            this.update({ page: event.page ? event.page + 1 : null });
        }
    }
}
