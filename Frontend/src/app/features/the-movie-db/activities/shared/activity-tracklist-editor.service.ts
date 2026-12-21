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

import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MessageService } from '@openng/optimus-ui/api';
import { finalize, switchMap } from 'rxjs';
import { TracklistFormDialogService } from '../../tracklists/tracklist/services/tracklist-form-dialog.service';
import { TracklistService } from '../../tracklists/tracklist/services/tracklist.service';
import { ActivityCache } from './activity-cache';

@Injectable()
export class ActivityTracklistEditor {
    private readonly api = inject(TracklistService);
    private readonly forms = inject(TracklistFormDialogService);
    private readonly cache = inject(ActivityCache);
    private readonly messages = inject(MessageService);
    private readonly destroyRef = inject(DestroyRef);
    readonly busy = signal(false);

    edit(id: number): void {
        if (this.busy()) return;
        this.busy.set(true);
        this.api.getTracklist(id).pipe(
            switchMap(tracklist => this.forms.open({ mode: 'edit', tracklist })),
            takeUntilDestroyed(this.destroyRef),
            finalize(() => this.busy.set(false)),
        ).subscribe({
            next: result => {
                if (result) this.cache.invalidate();
            },
            error: () => this.messages.add({ severity: 'error', summary: 'Trackliste konnte nicht geöffnet werden.' }),
        });
    }
}
