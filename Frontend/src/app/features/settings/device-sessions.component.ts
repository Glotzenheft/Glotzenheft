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

import { DatePipe } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, inject, OnInit, output, signal } from '@angular/core';
import { Router } from '@angular/router';
import { MessageService } from '@openng/optimus-ui/api';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { firstValueFrom } from 'rxjs';
import { sessionHint } from '../../core/auth/session-hint';
import { AUTHENTICATION_URLS } from '../../core/constants/urls.constants';
import { IT_USER_REPOSITORY } from '../../core/interfaces/user.repository';

interface DeviceSession {
    id: string;
    label: string;
    createdAt: number;
    lastActive: number;
    rememberedUntil: number | null;
    mobileUntil?: number;
    current: boolean;
}

const endpoint = '/api/auth/sessions';

@Component({
    selector: 'app-device-sessions',
    imports: [DatePipe, DialogModule],
    templateUrl: './device-sessions.component.html',
    styleUrl: './device-sessions.component.css',
    host: { '(document:keydown.escape)': 'cancel()' },
})
export class DeviceSessionsComponent implements OnInit {
    private readonly messages = inject(MessageService);
    private readonly http = inject(HttpClient);
    private readonly users = inject(IT_USER_REPOSITORY);
    private readonly router = inject(Router);
    private readonly hint = sessionHint();
    readonly closed = output<void>();
    readonly sessions = signal<DeviceSession[]>([]);
    readonly target = signal<DeviceSession | 'all' | null>(null);
    readonly loading = signal(false);
    readonly saving = signal(false);
    readonly error = signal('');

    ngOnInit(): void {
        void this.load();
    }

    async load(): Promise<void> {
        this.loading.set(true);
        this.error.set('');
        try {
            const devices = await firstValueFrom(this.http.get<DeviceSession[]>(endpoint, { timeout: 8000, transferCache: false }));
            this.sessions.set(devices.sort((a, b) => Number(b.current) - Number(a.current)));
        } catch {
            this.error.set('Die Geräte konnten nicht geladen werden.');
        } finally {
            this.loading.set(false);
        }
    }

    cancel(): void {
        if (this.saving()) return;
        if (!this.target()) return this.closed.emit();
        this.error.set('');
        this.target.set(null);
    }

    async revoke(): Promise<void> {
        const device = this.target();
        if (!device || this.saving() || sessionHint() !== this.hint) return;
        this.saving.set(true);
        this.error.set('');
        try {
            const url = device === 'all' ? endpoint : endpoint + '/' + device.id;
            await firstValueFrom(this.http.delete(url, { timeout: 8000 }));
            if (sessionHint() !== this.hint) return;
            this.messages.add({
                severity: 'success',
                summary: device === 'all' ? 'Auf allen Geräten abgemeldet'
                    : device.current ? 'In diesem Browser abgemeldet' : 'Gerät abgemeldet',
                detail: device !== 'all' && !device.current ? device.label : undefined,
            });
            if (device === 'all' || device.current) {
                this.users.logoutOfAccount();
                await this.router.navigateByUrl('/' + AUTHENTICATION_URLS.logIn, { replaceUrl: true });
                return;
            }
            this.sessions.update(sessions => sessions.filter(item => item.id !== device.id));
            this.target.set(null);
        } catch (error) {
            if (error instanceof HttpErrorResponse && error.status === 404) {
                this.target.set(null);
                await this.load();
            } else {
                this.error.set('Die Abmeldung konnte nicht bestätigt werden. Bitte versuche es erneut.');
            }
        } finally {
            this.saving.set(false);
        }
    }
}
