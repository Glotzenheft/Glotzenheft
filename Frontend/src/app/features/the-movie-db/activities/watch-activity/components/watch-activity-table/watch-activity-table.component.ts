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

import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { CommonModule, NgOptimizedImage } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ActivitySearchComponent } from '../../../shared/components/activity-search/activity-search.component';
import { Select } from '@openng/optimus-ui/select';
import { Tooltip } from '@openng/optimus-ui/tooltip';
import { Button } from '@openng/optimus-ui/button';
import { RuntimePipe } from '../../../../../../shared/pipes/runtime/runtime.pipe';
import { ImageModule } from '@openng/optimus-ui/image';
import { PaginatorModule, PaginatorState } from '@openng/optimus-ui/paginator';
import { ProgressSpinnerModule } from '@openng/optimus-ui/progressspinner';
import { MediaType } from '../../../../media/models/enums/media-type.enum';
import { WatchActivityDayResponseDto, ActivityMedia, ActivityScope, WatchActivity } from '../../models/watch-activity';
import { MEDIA_DETAILS_URLS } from '../../../../../../core/constants/urls.constants';
import { TMDB_ORIGINAL_IMAGE_PATH, TMDB_POSTER_PATH } from '../../../../../../shared/variables/tmdb-vars';
import { DatetimeWithUnitFormattingPipe } from '../../../../../../shared/pipes/datetime-with-unit-formatting/datetime-with-unit-formatting.pipe';

import { WATCH_ACTIVITY_STATE_PROVIDERS, WatchActivityStateService } from '../../services/watch-activity-state.service';

interface ActivityDay {
    date: string;
    label: string;
    summary?: WatchActivityDayResponseDto;
    activities: WatchActivity[];
}

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-watch-activity-table',
    imports: [CommonModule, FormsModule, RouterLink, ImageModule, NgOptimizedImage, PaginatorModule,
        ProgressSpinnerModule, DatetimeWithUnitFormattingPipe, RuntimePipe, ActivitySearchComponent, Select, Tooltip, Button],
    providers: [WATCH_ACTIVITY_STATE_PROVIDERS],
    templateUrl: './watch-activity-table.component.html',
    styleUrl: './watch-activity-table.component.css',
})
export class WatchActivityTableComponent {
    readonly media = input<ActivityMedia>();
    readonly tagId = input<number>();
    private readonly scope = computed<ActivityScope | undefined>(() => {
        const tagId = this.tagId();
        return tagId === undefined ? this.media() : { type: 'tags', id: tagId };
    });
    readonly showMediaFilter = input(true);
    protected readonly mediaOptions = [
        { label: 'Alle Medien', value: 'all', icon: 'pi pi-filter' },
        { label: 'Filme', value: MediaType.MOVIE, icon: 'pi pi-video' },
        { label: 'Serien', value: MediaType.TV_SHOW, icon: 'pi pi-desktop' },
    ];
    // A detail page can keep the table state alive across routed tabs.
    protected readonly state = inject(WatchActivityStateService, { skipSelf: true, optional: true })
        ?? inject(WatchActivityStateService, { self: true });
    protected readonly urls = MEDIA_DETAILS_URLS;
    protected readonly originalPosterPath = TMDB_ORIGINAL_IMAGE_PATH;
    protected readonly posterPath = TMDB_POSTER_PATH;
    protected readonly pageSizes = [10, 25, 50, 100, 250, 500];
    protected readonly viewOptions = [
        { label: 'Aktivität und Tagestrenner', value: 'grouped', icon: 'pi pi-list' },
        { label: 'Nur Aktivität', value: 'activities', icon: 'pi pi-play' },
        { label: 'Nur Tagestrenner', value: 'days', icon: 'pi pi-calendar' },
    ];
    private readonly dayFormat = new Intl.DateTimeFormat('de-DE', {
        weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC',
    });

    protected readonly days = computed(() => {
        const result = this.state.response();
        if (!result) return [];
        const summaries = new Map(result.days.map(summary => [summary.day, summary]));
        const days: ActivityDay[] = [];
        for (const activity of result.results) {
            const date = activity.date.slice(0, 10);
            let day = days.at(-1);
            if (day?.date !== date) {
                day = { date, label: this.dayFormat.format(new Date(date)), summary: summaries.get(date), activities: [] };
                days.push(day);
            }
            day.activities.push(activity);
        }
        return days;
    });

    constructor() {
        effect(() => this.state.setContext(this.scope(), this.showMediaFilter() && !this.media()));
    }

    protected changePage(event: PaginatorState): void {
        if (event.rows !== undefined && event.rows !== this.state.rows()) {
            this.state.rows.set(event.rows);
        } else {
            this.state.page.set((event.page ?? 0) + 1);
        }
    }
}
