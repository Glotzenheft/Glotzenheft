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

import { Component, input } from '@angular/core';
import { TRACKLIST_STATUS_COLORS } from '../../../../../../core/constants/color.constants';
import { TRACKLIST_STATUS_LABELS_DE } from '../../models/constants/tracklist-status.constants';
import { TracklistStatusEnum } from '../../models/enums/tracklist-status.enum';

@Component({
    selector: 'app-tracklist-poster-summary',
    host: { class: 'poster-glass' },
    template: `
        <span class="rating">
            <i class="pi pi-star-fill" aria-hidden="true"></i>
            <span aria-label="Tracklistenbewertung">{{ rating() ?? '–' }}</span>
        </span>
        @if (status(); as value) {
            <span class="status" [style.--status-color]="colors[value]">
                {{ labels[value] }}
                @if (rewatching()) {
                    <i class="pi pi-replay" role="img" aria-label="Rewatch"></i>
                }
            </span>
        }
    `,
    styleUrl: './tracklist-poster-summary.component.css',
})
export class TracklistPosterSummaryComponent {
    readonly rating = input.required<number | null>();
    readonly status = input.required<TracklistStatusEnum>();
    readonly rewatching = input(false);
    readonly labels = TRACKLIST_STATUS_LABELS_DE;
    readonly colors = TRACKLIST_STATUS_COLORS;
}
