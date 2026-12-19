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

import {ChangeDetectionStrategy, Component, computed, inject, linkedSignal} from '@angular/core';
import {Dialog} from '@openng/optimus-ui/dialog';
import {Button} from '@openng/optimus-ui/button';
import {TracklistTagDetailStateService} from '../../../services/tracklist-tag-detail-state.service';
import {TracklistCardResponseDto} from '../../../../../tracklists/tracklist/models/response/tracklist-card-response.dto';
import {MediaType} from '../../../../../media/models/enums/media-type.enum';
import {TracklistCardComponent, totalEpisodes} from '../../../../../tracklists/tracklist/components/tracklist-card/tracklist-card.component';
import {TracklistGridComponent} from '../../../../../tracklists/components/tracklist-grid/tracklist-grid.component';
import {injectTracklistQuery} from '../../../../../tracklists/components/tracklist-query';

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'app-tracklist-tag-detail-tracklists-tab',
    imports: [Dialog, Button, TracklistCardComponent, TracklistGridComponent],
    templateUrl: './tracklist-tag-detail-tracklists-tab.component.html',
    styleUrl: './tracklist-tag-detail-tracklists-tab.component.css'
})
export class TracklistTagDetailTracklistsTabComponent {
    readonly state = inject(TracklistTagDetailStateService);
    readonly tracklists = computed(() => this.state.tagData()?.tracklists ?? []);
    readonly criteria = injectTracklistQuery();

    public filteredAndSortedTracklists = computed(() => {
        let list = this.tracklists();

        const search = this.criteria().search.toLowerCase();
        const statuses = this.criteria().status;
        const mediaTypes = this.criteria().mediaType;
        const ratings = this.criteria().rating;

        // 1. Filtern
        if (search || statuses.length || mediaTypes.length || ratings.length) {
            list = list.filter(t => {
                const matchSearch = !search ||
                    (t.tracklistName?.toLowerCase().includes(search) ||
                        t.mediaName?.toLowerCase().includes(search) ||
                        t.mediaOriginalName?.toLowerCase().includes(search));

                const matchStatus = !statuses.length || (t.tracklistStatus && statuses.includes(t.tracklistStatus));
                const matchMediaType = !mediaTypes.length || (t.mediaType && mediaTypes.includes(t.mediaType));
                const matchRating = !ratings.length ||
                    (t.tracklistRating !== null && (ratings.includes('rated') || ratings.includes(String(t.tracklistRating)))) ||
                    (ratings.includes('unrated') && t.tracklistRating === null);

                return matchSearch && matchStatus && matchMediaType && matchRating;
            });
        }

        // 2. Sortieren
        const sortBy = this.criteria().sortBy;
        const sortOrder = this.criteria().sortOrder === 'asc' ? 1 : -1;

        const value = (row: TracklistCardResponseDto) => {
            if (sortBy === 'releaseDate') {
                return row.tracklistCustomAirDate ?? row.mediaSeasonAirDate ?? row.mediaFirstAirDate;
            }
            if (sortBy === 'episodeCount') {
                return row.mediaType === MediaType.MOVIE ? 1 : totalEpisodes(row) ?? 0;
            }
            return row[sortBy];
        };

        list = [...list].sort((a, b) => {
            const valA = value(a);
            const valB = value(b);
            if (valA === valB) return 0;
            if (valA === null || valA === undefined || valA === '') return 1; // Leere/Null Werte immer ans Ende packen
            if (valB === null || valB === undefined || valB === '') return -1;

            if (typeof valA === 'string' && typeof valB === 'string') {
                return valA.localeCompare(valB) * sortOrder;
            }

            return (valA < valB ? -1 : 1) * sortOrder;
        });

        return list;
    });

    private readonly batchSize = 24;
    private readonly limit = linkedSignal({ source: this.criteria, computation: () => this.batchSize });
    readonly visibleTracklists = computed(() => this.filteredAndSortedTracklists().slice(0, this.limit()));

    showMore(): void {
        this.limit.update(limit => limit + this.batchSize);
    }

}
