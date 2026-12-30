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
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CurrentAccount, CurrentAccountService } from '../auth/current-account.service';
import { sessionHint } from '../auth/session-hint';
import { SfwService } from './sfw.service';

export interface SiteInfo {
    rememberDays: number;
    maintenance: boolean;
    notice: string;
    registration: 'open' | 'verified' | 'invite' | 'closed';
}

@Injectable({providedIn: 'root'})
export class SiteService {
    private readonly http = inject(HttpClient);
    private readonly account = inject(CurrentAccountService).account;
    private readonly sfw = inject(SfwService);
    private revision = 0;
    readonly info = signal<SiteInfo>({ maintenance: false, notice: '', registration: 'open', rememberDays: 30 });

    async refresh(): Promise<void> {
        const revision = ++this.revision;
        try {
            const options = {transferCache: false, timeout: 8000};
            const info = await firstValueFrom(this.http.get<SiteInfo>('/api/site', options));
            if (revision !== this.revision) return;
            if (this.info().maintenance && !info.maintenance && sessionHint() && !this.account()?.roles.includes('ROLE_ADMIN')) {
                await this.sfw.load();
                if (revision !== this.revision) return;
            }
            this.info.set(info);
        } catch { /* Keep the last confirmed state on connection failures. */ }
    }

    private profileRevision = 0;

    async refreshAccess(): Promise<void> {
        const previous = this.account();
        if (!previous) return;
        const revision = ++this.profileRevision;
        try {
            const profile = await firstValueFrom(this.http.get<CurrentAccount>('/api/auth/me', {transferCache:false, timeout:8000}));
            if (revision === this.profileRevision && previous === this.account() && profile.id === previous.id) {
                this.account.set(profile);
            }
        } catch {
            if (revision === this.profileRevision && previous === this.account()) {
                this.account.set({...previous, access:undefined});
            }
        }
    }

    async initialize(): Promise<void> {
        await this.refresh();
        const hint = sessionHint();
        if (!hint) return;
        try {
            const profile = await firstValueFrom(this.http.get<CurrentAccount>('/api/auth/me', {transferCache:false, timeout:8000}));
            if (sessionHint() === hint && profile.status === 'active') this.account.set(profile);
        } catch { this.account.set(null); }
    }

    maintenance(): void {
        ++this.revision;
        this.info.update(info => ({...info, maintenance:true}));
    }
}
