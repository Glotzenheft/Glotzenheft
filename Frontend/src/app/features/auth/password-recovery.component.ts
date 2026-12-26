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

import { isPlatformBrowser, Location } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, NgZone, PLATFORM_ID, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { PasswordModule } from '@openng/optimus-ui/password';
import { firstValueFrom } from 'rxjs';
import { AUTHENTICATION_URLS } from '../../core/constants/urls.constants';

@Component({
    selector: 'app-password-recovery',
    imports: [FormsModule, RouterLink, InputTextModule, PasswordModule],
    templateUrl: './password-recovery.component.html',
})
export class PasswordRecoveryComponent {
    private readonly http = inject(HttpClient);
    private readonly route = inject(ActivatedRoute);
    private readonly location = inject(Location);
    private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
    private readonly destroy = inject(DestroyRef);
    private readonly zone = inject(NgZone);
    private readonly api = '/api/password-reset/';
    private token = '';
    private timer?: number;
    readonly auth = AUTHENTICATION_URLS;
    readonly step = signal<'request' | 'checking' | 'invalid' | 'password' | 'done'>(
        this.route.snapshot.data['recoveryLink'] ? 'checking' : 'request',
    );
    readonly busy = signal(false);
    readonly error = signal('');
    readonly sent = signal(false);
    readonly seconds = signal(0);
    email = '';
    password = '';
    repeat = '';

    ngOnInit(): void {
        this.destroy.onDestroy(() => {
            window.clearInterval(this.timer);
            this.token = this.password = this.repeat = '';
        });
        if (!this.browser || this.step() !== 'checking') return;
        const fragment = this.route.snapshot.fragment ?? '';
        if (fragment) this.location.replaceState('/' + this.auth.recover);
        if (!/^[a-f0-9]{64}$/.test(fragment)) {
            this.step.set('invalid');
            return;
        }
        this.token = fragment;
        void this.submit();
    }

    private cooldown(seconds: number): void {
        window.clearInterval(this.timer);
        this.seconds.set(seconds);
        const end = Date.now() + seconds * 1000;
        this.zone.runOutsideAngular(() => {
            this.timer = window.setInterval(() => {
                this.seconds.set(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
                if (!this.seconds()) window.clearInterval(this.timer);
            }, 1000);
        });
    }

    async submit(): Promise<void> {
        const step = this.step();
        if (this.busy() || this.seconds() || step === 'done' || step === 'invalid') return;
        this.error.set('');
        if (step === 'request') {
            this.email = this.email.trim();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email)) {
                this.error.set('Bitte gib eine gültige E-Mail-Adresse ein.');
                return;
            }
        }
        if (step === 'password') {
            const length = Array.from(this.password).length;
            if (length < 15 || length > 128 || !this.password.trim()) {
                this.error.set('Wähle 15 bis 128 Zeichen. Leerzeichen allein reichen nicht aus.');
                return;
            }
            if (this.password !== this.repeat) {
                this.error.set('Die Passwörter stimmen nicht überein.');
                return;
            }
        }

        this.busy.set(true);
        try {
            if (step === 'request') {
                await firstValueFrom(this.http.post(this.api + 'request', { email: this.email }));
                if (this.destroy.destroyed) return;
                this.sent.set(true);
                this.cooldown(60);
            } else if (step === 'checking') {
                await firstValueFrom(this.http.post(this.api + 'check', { token: this.token }));
                this.step.set('password');
            } else {
                await firstValueFrom(this.http.post(this.api + 'confirm', { token: this.token, new_password: this.password }));
                this.token = '';
                this.step.set('done');
            }
        } catch (error) {
            if (this.destroy.destroyed) return;
            const status = error instanceof HttpErrorResponse ? error.status : 0;
            if (status === 410) {
                this.token = '';
                this.step.set('invalid');
            } else if (status === 429 && error instanceof HttpErrorResponse) {
                this.cooldown(Number(error.headers.get('Retry-After')) || 60);
                this.error.set('Zu viele Anfragen. Bitte warte einen Moment.');
            } else {
                this.error.set(status === 422 ? 'Bitte überprüfe deine Eingaben.' :
                    'Die Anfrage ist fehlgeschlagen. Bitte versuche es erneut.');
            }
        } finally {
            this.password = this.repeat = '';
            this.busy.set(false);
        }
    }
}
