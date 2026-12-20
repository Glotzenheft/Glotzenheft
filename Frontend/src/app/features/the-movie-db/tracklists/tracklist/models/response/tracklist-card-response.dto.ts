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

import { MediaType } from '../../../../media/models/enums/media-type.enum';
import {TracklistStatusEnum} from '../enums/tracklist-status.enum';
import {TracklistTagLightResponseDto} from '../../../../tags-and-groups/tracklist-tag/models/response/tracklist-tag-light-response.dto';

export interface TracklistCardResponseDto {
    tags: TracklistTagLightResponseDto[];
    isRewatching: boolean;
    hasComment: boolean;
    createdAt: string | null;
    updatedAt: string | null;
    id: number;
    tracklistName: string;
    mediaId: number;
    mediaAdult: boolean;
    mediaName: string;
    mediaOriginalName: string;
    mediaPosterPath: string | null;
    mediaFirstAirDate: string | null;
    mediaType: MediaType;
    mediaSeasonNumber: number | null;
    mediaSeasonAirDate: string | null;
    mediaSeasonEpisodeCount: number | null;
    mediaSeasonPosterPath: string | null;
    mediaRunTime: number | null;
    tracklistStatus: TracklistStatusEnum;
    tracklistRating: number | null;
    tracklistCustomAirDate: string | null;
    tracklistStartDateTime: string | null;
    tracklistFinishDateTime: string | null;
    tracklistCustomPosterPath: string | null;
    tracklistLanguage: string | null;
    tracklistSubtitle: string | null;
    tracklistSeasonCustomSeasonNumber: number | null;
    tracklistSeasonCustomPartNumber: number | null;
    tracklistSeasonFirstEpisodeNumber: number | null;
    tracklistSeasonLastEpisodeNumber: number | null;
    watchedEpisodes: number | null;
}
