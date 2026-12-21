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

import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from '@openng/optimus-ui/button';
import { DatePicker } from '@openng/optimus-ui/datepicker';
import { Dialog } from '@openng/optimus-ui/dialog';
import { Select } from '@openng/optimus-ui/select';
import { MediaType } from '../../../../media/models/enums/media-type.enum';
import { formatTracklistDate, parseTracklistDate } from '../../../../tracklists/tracklist/utils/tracklist-form.utils';
import { TracklistActivityQuery } from '../../models/tracklist-activity';

export type ActivityFilters = Pick<TracklistActivityQuery, 'media_type' | 'date_from' | 'date_to' | 'is_rewatching'>;

@Component({
    selector: 'app-tracklist-activity-filters',
    imports: [FormsModule, Button, DatePicker, Dialog, Select],
    templateUrl: './tracklist-activity-filters.component.html',
    styleUrl: './tracklist-activity-filters.component.css',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TracklistActivityFiltersComponent {
    readonly filters = input.required<ActivityFilters>();
    readonly apply = output<ActivityFilters>();
    protected readonly count = computed(() => Object.keys(this.filters()).length);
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
    protected media: MediaType | 'all' = 'all';
    protected rewatch: boolean | 'all' = 'all';
    protected from: Date | null = null;
    protected to: Date | null = null;

    protected open(): void {
        const filters = this.filters();
        this.media = filters.media_type ?? 'all';
        this.rewatch = filters.is_rewatching ?? 'all';
        this.from = parseTracklistDate(filters.date_from ?? null);
        this.to = parseTracklistDate(filters.date_to ?? null);
        this.visible = true;
    }

    protected submit(reset = false): void {
        this.apply.emit(reset ? {} : {
            ...(this.media !== 'all' && { media_type: this.media }),
            ...(this.rewatch !== 'all' && { is_rewatching: this.rewatch }),
            ...(this.from && { date_from: formatTracklistDate(this.from)! }),
            ...(this.to && { date_to: formatTracklistDate(this.to)! }),
        });
        this.visible = false;
    }
}
