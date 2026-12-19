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

import { Pipe, PipeTransform } from '@angular/core';
import { MediaDetailDataResponseDto } from '../../../../media/models/response/media-detail-data-response.dto';
import { TracklistCardResponseDto } from '../../models/response/tracklist-card-response.dto';
import { TracklistResponseDto } from '../../models/response/tracklist-response.dto';

@Pipe({ name: 'movieTracklistCard' })
export class MovieTracklistCardPipe implements PipeTransform {
    transform(
        row: TracklistResponseDto,
        media: MediaDetailDataResponseDto,
    ): TracklistCardResponseDto {
        return {
            id: row.id,
            tracklistName: row.tracklistName,
            tags: row.tags,
            isRewatching: row.isRewatching,
            hasComment: !!row.comment?.trim(),
            createdAt: row.createdAt,
            updatedAt: row.updatedAt,
            tracklistStatus: row.status,
            tracklistRating: row.rating,
            tracklistCustomPosterPath: row.customPosterPath,
            tracklistCustomAirDate: row.customAirDate,
            tracklistStartDateTime: row.startDate,
            tracklistFinishDateTime: row.finishDate,
            tracklistLanguage: row.language,
            tracklistSubtitle: row.subtitle,
            mediaId: media.id,
            mediaType: media.type,
            mediaAdult: media.adult,
            mediaName: media.name,
            mediaOriginalName: media.originalName,
            mediaPosterPath: row.media.posterPath || media.posterPath,
            mediaFirstAirDate: media.firstAirDate,
            mediaRunTime: media.runtime,
            mediaSeasonNumber: null,
            mediaSeasonAirDate: null,
            mediaSeasonEpisodeCount: null,
            mediaSeasonPosterPath: null,
            tracklistSeasonCustomSeasonNumber: null,
            tracklistSeasonCustomPartNumber: null,
            tracklistSeasonFirstEpisodeNumber: null,
            tracklistSeasonLastEpisodeNumber: null,
            watchedEpisodes: null,
        };
    }
}
