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

import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePicker } from '@openng/optimus-ui/datepicker';
import { Dialog } from '@openng/optimus-ui/dialog';
import { Select } from '@openng/optimus-ui/select';
import { SelectButton } from '@openng/optimus-ui/selectbutton';
import { activityViewOptions } from '../../../shared/activity-view';
import { TracklistActivityStateService } from '../../services/tracklist-activity-state.service';
import { TracklistViewPreferences } from '../../../../tracklists/components/tracklist-view-preferences';
import { activityPeriods, activityRange, ActivityPeriod } from './activity-period';
import { MediaType } from '../../../../media/models/enums/media-type.enum';
import { formatTracklistDate, parseTracklistDate } from '../../../../tracklists/tracklist/utils/tracklist-form.utils';
import { TracklistActivityQuery } from '../../models/tracklist-activity';

export type ActivityFilters = Pick<TracklistActivityQuery, 'media_type' | 'date_from' | 'date_to' | 'is_rewatching'>;

@Component({
    selector: 'app-tracklist-activity-options',
    imports: [FormsModule, DatePicker, Dialog, Select, SelectButton],
    templateUrl: './tracklist-activity-options.component.html',
    styleUrl: './tracklist-activity-options.component.css',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TracklistActivityOptionsComponent {
    readonly filters = input.required<ActivityFilters>();
    readonly apply = output<ActivityFilters>();
    protected readonly view = inject(TracklistActivityStateService).view;
    protected readonly viewOptions = activityViewOptions;
    protected readonly preferences = inject(TracklistViewPreferences);
    protected readonly periods = activityPeriods;
    protected readonly dateFields = [
        { key: 'from', label: 'Von' },
        { key: 'to', label: 'Bis einschließlich' },
    ] as const;
    protected period: ActivityPeriod = 'custom';
    protected readonly mediaOptions = [
        { label: 'Alle Medien', value: 'all' },
        { label: 'Filme', value: MediaType.MOVIE },
        { label: 'Serien', value: MediaType.TV_SHOW },
    ];
    protected readonly rewatchOptions = [
        { label: 'Alle', value: 'all' },
        { label: 'Erstansicht', value: false },
        { label: 'Rewatch', value: true },
    ];
    protected visible = false;
    protected calendar: DatePicker | null = null;
    protected media: MediaType | 'all' = 'all';
    protected rewatch: boolean | 'all' = 'all';
    protected dates: Record<'from' | 'to', Date | string | null> = { from: null, to: null };

    protected get startDate(): Date | undefined {
        return this.dates.from instanceof Date ? this.dates.from : undefined;
    }

    protected get endDate(): Date | undefined {
        return this.dates.to instanceof Date ? this.dates.to : undefined;
    }

    protected get dateError(): string {
        const { from, to } = this.dates;
        if (typeof from === 'string' || typeof to === 'string') return 'Bitte gib ein gültiges Datum im Format TT.MM.JJJJ ein.';
        return from && to && from > to ? 'Das Enddatum muss am oder nach dem Startdatum liegen.' : '';
    }

    protected startTyping(event: PointerEvent, picker: DatePicker): void {
        if (event.target instanceof HTMLInputElement && picker.overlayVisible) {
            this.calendar = null;
            picker.hideOverlay();
        }
    }

    protected setPeriod(period: ActivityPeriod): void {
        this.period = period;
        this.dates = activityRange(period, new Date());
    }

    protected open(): void {
        this.calendar = null;
        const filters = this.filters();
        this.media = filters.media_type ?? 'all';
        this.rewatch = filters.is_rewatching ?? 'all';
        this.dates = {
            from: parseTracklistDate(filters.date_from ?? null),
            to: parseTracklistDate(filters.date_to ?? null),
        };
        const today = new Date();
        this.period = this.periods.find(option => {
            const range = activityRange(option.value, today);
            return formatTracklistDate(range.from) === (filters.date_from ?? null)
                && formatTracklistDate(range.to) === (filters.date_to ?? null);
        })?.value ?? 'custom';
        this.visible = true;
    }

    protected submit(reset = false): void {
        if (!reset && this.dateError) return;
        this.apply.emit(reset ? {} : {
            ...(this.media !== 'all' && { media_type: this.media }),
            ...(this.rewatch !== 'all' && { is_rewatching: this.rewatch }),
            ...(this.startDate && { date_from: formatTracklistDate(this.startDate)! }),
            ...(this.endDate && { date_to: formatTracklistDate(this.endDate)! }),
        });
        this.visible = false;
    }
}
