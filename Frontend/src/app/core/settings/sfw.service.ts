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
import { computed, inject, Injectable, Injector, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { accountStorageKey } from '../constants/device-preferences';

const endpoint = '/api/user/settings/sfw';
const notificationPrefix = 'glotzenheft.sfw.changed.';
type Status = 'ready' | 'loading' | 'saving' | 'loadError' | 'saveError';

@Injectable({ providedIn: 'root' })
export class SfwService {
    private readonly injector = inject(Injector);
    private readonly confirmed = signal(false);
    private readonly state = signal<Status>('ready');
    private revision = 0;
    private account = accountStorageKey(notificationPrefix);
    readonly status = this.state.asReadonly();
    readonly enabled = this.confirmed.asReadonly();
    readonly busy = computed(() => this.status() === 'loading' || this.status() === 'saving');
    // Keep previous local queries and adult controls private until the account setting is known.
    readonly restricted = computed(() => this.enabled() || this.status() !== 'ready');

    reset(): void {
        ++this.revision;
        this.account = null;
        this.confirmed.set(false);
        this.state.set('ready');
    }

    async load(): Promise<void> {
        const key = accountStorageKey(notificationPrefix);
        if (!key) return this.reset();
        this.account = key;
        const revision = ++this.revision;
        this.state.set('loading');
        try {
            const response = await firstValueFrom(this.injector.get(HttpClient).get<{ sfwMode: boolean }>(
                endpoint, { timeout: 8000, transferCache: false },
            ));
            if (!this.current(revision, key)) return;
            if (typeof response?.sfwMode !== 'boolean') throw new Error('Invalid SFW response');
            this.confirmed.set(response.sfwMode);
            this.state.set('ready');
        } catch {
            if (this.current(revision, key)) this.state.set('loadError');
        }
    }

    async save(enabled: boolean): Promise<void> {
        const key = accountStorageKey(notificationPrefix);
        if (this.status() !== 'ready' || this.enabled() === enabled) return;
        if (!key || key !== this.account) {
            this.state.set('saveError');
            return;
        }
        const revision = ++this.revision;
        this.state.set('saving');
        try {
            const response = await firstValueFrom(this.injector.get(HttpClient).put<{ sfwMode: boolean }>(
                endpoint, { sfwMode: enabled }, { timeout: 8000 },
            ));
            if (!this.current(revision, key)) return;
            if (response?.sfwMode !== enabled) throw new Error('Unconfirmed SFW update');
            this.confirmed.set(enabled);
            this.state.set('ready');
            try {
                // Invalidate other tabs without storing a second copy of the account setting.
                localStorage.setItem(key, String(Date.now()));
            } catch {
                // The server already confirmed the change.
            }
        } catch {
            if (this.current(revision, key)) this.state.set('saveError');
        }
    }

    refreshTab(): void {
        const key = accountStorageKey(notificationPrefix);
        if (key !== this.account || (key && !this.busy())) window.location.reload();
    }

    isNotification(key: string): boolean {
        return key === accountStorageKey(notificationPrefix);
    }

    private current(revision: number, key: string): boolean {
        return revision === this.revision && key === accountStorageKey(notificationPrefix);
    }
}
