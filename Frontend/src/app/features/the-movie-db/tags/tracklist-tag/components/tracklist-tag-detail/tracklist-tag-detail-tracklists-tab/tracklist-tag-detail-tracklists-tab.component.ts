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

import { FeatureAccess } from '../../../../../../../core/auth/feature-access';
import {ChangeDetectionStrategy, Component, computed, inject, linkedSignal} from '@angular/core';
import {Dialog} from '@openng/optimus-ui/dialog';
import {Button} from '@openng/optimus-ui/button';
import {TracklistTagDetailStateService} from '../../../services/tracklist-tag-detail-state.service';
import {TracklistCardResponseDto} from '../../../../../tracklists/tracklist/models/response/tracklist-card-response.dto';
import {MediaType} from '../../../../../media/models/enums/media-type.enum';
import {TracklistCardComponent, totalEpisodes} from '../../../../../tracklists/tracklist/components/tracklist-card/tracklist-card.component';
import {TracklistGridComponent} from '../../../../../tracklists/components/tracklist-grid/tracklist-grid.component';
import {matchesTracklist} from '../../../../../tracklists/components/tracklist-filters';
import {injectTracklistQuery} from '../../../../../tracklists/components/tracklist-query';

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'app-tracklist-tag-detail-tracklists-tab',
    imports: [Dialog, Button, TracklistCardComponent, TracklistGridComponent],
    templateUrl: './tracklist-tag-detail-tracklists-tab.component.html',
    styleUrl: './tracklist-tag-detail-tracklists-tab.component.css'
})
export class TracklistTagDetailTracklistsTabComponent {
    readonly access = inject(FeatureAccess);
    readonly state = inject(TracklistTagDetailStateService);
    readonly tracklists = computed(() => this.state.tagData()?.tracklists ?? []);
    readonly criteria = injectTracklistQuery();

    public filteredAndSortedTracklists = computed(() => {
        const list = this.tracklists().filter(matchesTracklist(this.criteria()));
        const sortBy = this.criteria().sortBy;
        const sortOrder = this.criteria().sortOrder === 'asc' ? 1 : -1;

        const value = (row: TracklistCardResponseDto) => {
            if (sortBy === 'releaseDate') {
                return row.tracklistCustomAirDate ?? row.mediaSeasonAirDate ?? row.mediaFirstAirDate;
            }
            if (sortBy === 'episodeCount') {
                return row.mediaType === MediaType.MOVIE ? 1 : totalEpisodes(row) ?? 0;
            }
            if (sortBy === 'tagCount') return row.tags?.length ?? 0;
            if (sortBy === 'watchedEpisodes') return row.watchedEpisodes ?? 0;
            if (sortBy === 'updatedAt') return row.updatedAt ?? row.createdAt;
            return row[sortBy];
        };

        return list.sort((a, b) => {
            const valA = value(a);
            const valB = value(b);
            if (valA === valB) return a.id - b.id;
            if (valA === null || valA === undefined || valA === '') return 1; // Leere/Null Werte immer ans Ende packen
            if (valB === null || valB === undefined || valB === '') return -1;

            if (typeof valA === 'string' && typeof valB === 'string') {
                return valA.localeCompare(valB) * sortOrder;
            }

            return (valA < valB ? -1 : 1) * sortOrder;
        });
    });

    private readonly batchSize = 24;
    private readonly limit = linkedSignal({ source: this.criteria, computation: () => this.batchSize });
    readonly visibleTracklists = computed(() => this.filteredAndSortedTracklists().slice(0, this.limit()));

    showMore(): void {
        this.limit.update(limit => limit + this.batchSize);
    }
}
