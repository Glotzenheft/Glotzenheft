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

import { inject, Injectable } from '@angular/core';
import { MessageService } from '@openng/optimus-ui/api';

const pendingKey = 'glotzenheft.sessionEnded';

@Injectable({ providedIn: 'root' })
export class SessionNoticeService {
    private readonly messages = inject(MessageService);
    private ready = false;
    private pending = false;
    private shownUntil = 0;

    get recentlyEnded(): boolean {
        return this.pending || Date.now() < this.shownUntil;
    }

    // The initial settings request can return 401 before the global toast is mounted.
    mounted(): void {
        this.ready = true;
        if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(pendingKey)) {
            sessionStorage.removeItem(pendingKey);
            this.pending = true;
        }
        if (this.pending) this.ended();
    }

    beforeTabReload(): void {
        sessionStorage.setItem(pendingKey, '1');
    }

    ended(): void {
        if (!this.ready) {
            this.pending = true;
            return;
        }
        this.pending = false;
        this.shownUntil = Date.now() + 5000;
        this.messages.add({
            severity: 'info', summary: 'Sitzung beendet',
            detail: 'Du wurdest abgemeldet. Bitte melde dich erneut an.', life: 5000,
        });
    }
}
