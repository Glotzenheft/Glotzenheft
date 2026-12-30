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

import { TracklistStatusEnum } from '../../../../tracklists/tracklist/models/enums/tracklist-status.enum';
import {TracklistCardResponseDto} from '../../../../tracklists/tracklist/models/response/tracklist-card-response.dto';
import {TracklistTagLightResponseDto} from './tracklist-tag-light-response.dto';

export interface TracklistTagResponseDto extends TracklistTagLightResponseDto {
    statistics: TracklistTagStatistics | null;
    tracklists: TracklistCardResponseDto[];
}

export interface TracklistTagStatistics {
    totalTracklists: number;
    ratedTracklists: number;
    unratedTracklists: number;
    averageRating: number | null;
    statusDistribution: Record<TracklistStatusEnum, number>;
    ratingDistribution: Record<number, number>;
}
