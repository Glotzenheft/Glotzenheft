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

import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { UC_GetHeader } from '../../../../../core/use-cases/media/get-header.use-case';
import { ActivityPageRequestDto } from '../../shared/models/activity-page';
import { ActivityScope, WatchActivitiesResponse } from '../models/watch-activity';

@Injectable({ providedIn: 'root' })
export class WatchActivityService {
    private readonly http = inject(HttpClient);
    private readonly getHeader = inject(UC_GetHeader);

    getPage(request: ActivityPageRequestDto, scope?: ActivityScope): Observable<WatchActivitiesResponse> | null {
        const headers = this.getHeader.execute();
        if (!headers) return null;

        const url = scope ? `/api/${scope.type}/${scope.id}/activities` : '/api/activities/watch';
        return this.http.get<WatchActivitiesResponse>(url, { headers, params: { ...request } });
    }
}
