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

import { Subject } from 'rxjs';
import { Injectable, linkedSignal, signal } from '@angular/core';
import { TracklistTagResponseDto } from '../models/response/tracklist-tag-response.dto';

@Injectable()
export class TracklistTagDetailStateService {
    tagData = signal<TracklistTagResponseDto | null>(null);
    readonly manageRequested = new Subject<void>();
    readonly pendingUnlink = linkedSignal(() => {
        this.tagData();
        return null as { id: number; tracklistName: string } | null;
    });
    readonly cardAction = new Subject<{ type: 'edit' | 'unlink'; id: number }>();
    readonly savingTracklists = signal(false);
    isLoading = signal<boolean>(true);
}
