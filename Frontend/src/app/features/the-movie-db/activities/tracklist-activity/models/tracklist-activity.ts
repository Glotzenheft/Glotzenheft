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

import { MediaType } from '../../../media/models/enums/media-type.enum';
import { TracklistStatusEnum } from '../../../tracklists/tracklist/models/enums/tracklist-status.enum';
import { TracklistPosters } from '../../../tracklists/tracklist/utils/tracklist-poster';
import { ActivityPageRequestDto } from '../../shared/models/activity-page';

export const tracklistEvents = {
    started: { label: 'Gestartet', icon: 'pi-play' },
    completed: { label: 'Abgeschlossen', icon: 'pi-check-circle' },
    dropped: { label: 'Abgebrochen', icon: 'pi-times-circle' },
} as const;

export type EventType = keyof typeof tracklistEvents;
export type EventFilter = 'all' | EventType;

export interface TracklistActivity extends TracklistPosters {
    eventType: EventType;
    date: string;
    tracklistId: number;
    tracklistName: string;
    status: TracklistStatusEnum;
    startDate: string | null;
    finishDate: string | null;
    rating: number | null;
    isRewatching: boolean;
    mediaId: number;
    mediaTitle: string;
    mediaAdult?: boolean;
    mediaType: MediaType;
}

export interface TracklistActivityQuery extends ActivityPageRequestDto {
    event_type?: EventType;
    date_from?: string;
    date_to?: string;
    is_rewatching?: boolean;
}

export interface TracklistActivityPage {
    page: number;
    total_pages: number;
    total_results: number;
    results: TracklistActivity[];
    days: { day: string; started: number; completed: number; dropped: number }[];
}
