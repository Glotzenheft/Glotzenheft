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

import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Image } from '@openng/optimus-ui/image';
import { MEDIA_DETAILS_URLS } from '../../../../../../core/constants/urls.constants';
import { TracklistStatusPipe } from '../../../../../../shared/pipes/tracklist-status/tracklist-status.pipe';
import { TracklistViewPreferences } from '../../../../tracklists/components/tracklist-view-preferences';
import { tracklistPosterPath, tracklistPosterUrl } from '../../../../tracklists/tracklist/utils/tracklist-poster';
import { EventFilter, TracklistActivity, tracklistEvents } from '../../models/tracklist-activity';

@Component({
    selector: 'app-tracklist-activity-table',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Image, RouterLink, TracklistStatusPipe],
    providers: [TracklistViewPreferences],
    templateUrl: './tracklist-activity-table.component.html',
    styleUrl: './tracklist-activity-table.component.css',
})
export class TracklistActivityTableComponent {
    readonly entries = input.required<TracklistActivity[]>();
    readonly filter = input.required<EventFilter>();
    private readonly preferences = inject(TracklistViewPreferences);
    private readonly failed = signal<string[]>([]);
    protected readonly mediaUrls = MEDIA_DETAILS_URLS;
    protected readonly events = tracklistEvents;
    protected readonly imageUrl = tracklistPosterUrl;
    protected readonly column = {
        all: 'Ereignis',
        started: 'Aktueller Status',
        completed: 'Bis zum Abschluss',
        dropped: 'Bis zum Abbruch',
    };

    protected poster(entry: TracklistActivity): string {
        return tracklistPosterPath(entry, this.preferences.view().poster, this.failed());
    }

    protected posterFailed(path: string): void {
        this.failed.update(paths => paths.includes(path) ? paths : [...paths, path]);
    }

    protected calendarSpan(entry: TracklistActivity): string {
        if (!entry.startDate || !entry.finishDate || entry.finishDate < entry.startDate) return '–';
        // Compare only ISO calendar days. A daylight saving transition does not change the day count.
        const days = (Date.parse(entry.finishDate.slice(0, 10)) - Date.parse(entry.startDate.slice(0, 10))) / 86400000;
        if (!Number.isFinite(days)) return '–';
        if (days === 0) return 'Am selben Tag';
        return days === 1 ? '1 Tag' : days + ' Tage';
    }
}
