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

import {inject, Injectable} from '@angular/core';
import {HttpClient, HttpParams} from '@angular/common/http';
import {Observable} from 'rxjs';
import {CreateTracklistRequestDto} from '../models/request/create-tracklist-request.dto';
import {UpdateTracklistRequestDto} from '../models/request/update-tracklist-request.dto';
import {TracklistLightResponseDto} from '../models/response/tracklist-light-response.dto';
import {TracklistResponseDto} from '../models/response/tracklist-response.dto';
import {TracklistSearchPaginatedResponseDto} from '../models/response/tracklist-search-paginated-response.dto';
import {TracklistQuery} from '../models/request/tracklist-overview-request.dto';
import {TracklistCardResponseDto} from '../models/response/tracklist-card-response.dto';

export interface TracklistOverviewPage {
    items: TracklistCardResponseDto[];
    filtered: number;
    total: number;
}

@Injectable({
    providedIn: 'root'
})
export class TracklistService {
    private readonly http = inject(HttpClient);
    private readonly baseUrl = '/api/tracklists';

    getOverview(query: TracklistQuery, page: number): Observable<TracklistOverviewPage> {
        const {status, mediaType, rating, features, exclude, ...criteria} = query;
        const params = new HttpParams({fromObject: {
            ...criteria, page, 'status[]': status, 'mediaType[]': mediaType, 'rating[]': rating,
            'features[]': features, 'exclude[]': exclude,
        }});
        return this.http.get<TracklistOverviewPage>(`${this.baseUrl}/overview`, {params});
    }

    getAllTracklists(): Observable<TracklistLightResponseDto[]> {
        return this.http.get<TracklistLightResponseDto[]>(this.baseUrl);
    }

    getTracklist(tracklistId: number): Observable<TracklistResponseDto> {
        return this.http.get<TracklistResponseDto>(`${this.baseUrl}/${tracklistId}`);
    }

    createTracklist(dto: CreateTracklistRequestDto): Observable<TracklistResponseDto> {
        return this.http.post<TracklistResponseDto>(this.baseUrl, dto);
    }

    updateTracklist(
        tracklistId: number,
        dto: UpdateTracklistRequestDto,
    ): Observable<TracklistResponseDto> {
        return this.http.patch<TracklistResponseDto>(`${this.baseUrl}/${tracklistId}`, dto);
    }

    deleteTracklist(tracklistId: number): Observable<void> {
        return this.http.delete<void>(`${this.baseUrl}/${tracklistId}`);
    }

    search(query: string, page: number = 1): Observable<TracklistSearchPaginatedResponseDto> {
        const params = new HttpParams()
            .set('q', query)
            .set('page', page.toString());

        return this.http.get<TracklistSearchPaginatedResponseDto>(`${this.baseUrl}/search`, { params });
    }
}
