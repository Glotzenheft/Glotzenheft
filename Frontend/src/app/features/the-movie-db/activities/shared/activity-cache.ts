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

import { Injectable, signal } from '@angular/core';
import { Observable, shareReplay } from 'rxjs';
import { accountStorageKey } from '../../../../core/constants/device-preferences';
import type { TracklistActivityPage, TracklistActivityQuery } from '../tracklist-activity/models/tracklist-activity';
import type { WatchActivitiesResponse } from '../watch-activity/models/watch-activity';
import type { ActivityPageRequestDto } from './models/activity-page';

class PageCache<Query, Result> {
    private readonly pages = new Map<string, Observable<Result>>();

    clear(): void {
        this.pages.clear();
    }

    get(query: Query, request: Observable<Result>): Observable<Result> {
        const key = JSON.stringify([accountStorageKey(''), query]);
        const cached = this.pages.get(key);
        // Keep recently used pages and bound memory when paging through large histories.
        this.pages.delete(key);
        const page = cached ?? request.pipe(shareReplay({ bufferSize: 1, refCount: true }));
        this.pages.set(key, page);
        if (this.pages.size > 20) this.pages.delete(this.pages.keys().next().value!);
        return page;
    }
}

// Scoped to the activities page so both routed tabs can reuse results until the page closes.
@Injectable()
export class ActivityCache {
    private readonly generation = signal(0);
    readonly revision = this.generation.asReadonly();
    readonly watch = new PageCache<ActivityPageRequestDto, WatchActivitiesResponse>();
    readonly tracklists = new PageCache<TracklistActivityQuery, TracklistActivityPage>();

    invalidate(): void {
        this.watch.clear();
        this.tracklists.clear();
        this.generation.update(value => value + 1);
    }
}
