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

export interface ActivityMedia {
    id: number;
    type: MediaType;
}

export type ActivityScope = ActivityMedia | { type: 'tags'; id: number };

export interface WatchActivityDayResponseDto {
    day: string;
    count: number;
    minutes: number;
}

export interface WatchActivity {
    date: string;
    episodeID: number | null;
    episodeNumber: number | null;
    mediaID: number;
    mediaTitle: string;
    mediaAdult?: boolean;
    posterPath: string | null;
    runtime: number | null;
    seasonID: number | null;
    seasonNumber: number | null;
    stillPath: string | null; // if episode
    tracklistEpisodeID: number | null;
    tracklistID: number;
    tracklistName: string;
    isRewatching: boolean;
    tracklistSeasonID: number | null;
    type: string;
}

export interface WatchActivitiesResponse {
    page: number;
    total_pages: number;
    total_results: number;
    results: WatchActivity[];
    days: WatchActivityDayResponseDto[];
}
