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

import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, NgZone, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { InputText } from '@openng/optimus-ui/inputtext';
import { AccountUsernameDirective } from '../../core/auth/account-username.directive';
import { firstValueFrom } from 'rxjs';

type Purpose = 'add' | 'authorize_change' | 'change' | 'remove' | 'relax';
type Action = 'request' | 'remove' | 'protect' | 'relax';

interface EmailState {
    address: string | null;
    pending: string | null;
    purpose: Purpose | null;
    protected: boolean;
    retryAfter: number;
}

@Component({
    selector: 'app-account-email',
    imports: [FormsModule, InputText, AccountUsernameDirective],
    template: `
        <h3>{{ state() && !state()?.address ? 'E-Mail-Adresse verknüpfen' : 'E-Mail-Adresse' }}</h3>
        @if (state(); as info) {
            @if (info.address) {
                <p>Bestätigt: <strong>{{ info.address }}</strong></p>
            }
            @if (info.purpose) {
                @switch (info.purpose) {
                    @case ('authorize_change') {
                        <p>Gib zuerst den Code aus deinem bisherigen Postfach ein. Danach senden wir einen Code an {{ info.pending }}.</p>
                    }
                    @case ('remove') { <p>Bestätige mit dem Code an {{ info.address }}, dass du die Adresse entfernen möchtest. Danach ist keine Wiederherstellung per E-Mail möglich.</p> }
                    @case ('relax') { <p>Bestätige mit dem Code an {{ info.address }}, dass künftig dein Passwort allein genügt.</p> }
                    @default {
                        <p>Wenn du <strong>{{ info.pending }}</strong> verwenden kannst, erhältst du einen sechsstelligen Code.</p>
                    }
                }
                <p>Der Code gilt zehn Minuten und verfällt nach fünf Fehlversuchen.</p>
                <form #verification="ngForm" (ngSubmit)="verify(info.purpose)">
                    <label for="email-code">Bestätigungscode</label>
                    <input pInputText id="email-code" name="code" inputmode="numeric" autocomplete="one-time-code"
                           [(ngModel)]="code" required pattern="[0-9]{6}" maxlength="6" [readonly]="busy()" />
                    <div class="glass-form-footer tracklist-footer"><div class="footer-row">
                        <button class="action-tile" type="button" [disabled]="busy()" (click)="post('cancel', {})">Abbrechen</button>
                        <button class="action-tile resend" type="button" [disabled]="busy() || remaining() > 0" (click)="post('resend', {})">
                            Neuer Code{{ remaining() ? ' (' + remaining() + ' s)' : '' }}
                        </button>
                        <button class="action-tile" [class.footer-danger]="info.purpose === 'remove'"
                                [class.footer-primary]="info.purpose !== 'remove'" type="submit" [disabled]="busy() || verification.invalid">
                            {{ info.purpose === 'remove' ? 'Adresse entfernen' : 'Bestätigen' }}
                        </button>
                    </div></div>
                </form>
            } @else if (action(); as task) {
                <form #request="ngForm" (ngSubmit)="submit(task, info)">
                    @switch (task) {
                        @case ('request') {
                            @if (info.address) { <p>Die bisherige Adresse bleibt bis zur Bestätigung der neuen Adresse aktiv.</p> }
                            <label for="account-email">{{ info.address ? 'Neue E-Mail-Adresse' : 'E-Mail-Adresse' }}</label>
                            <input pInputText type="email" id="account-email" name="email" autocomplete="email"
                                   [(ngModel)]="email" email required maxlength="254" [readonly]="busy()" />
                        }
                        @case ('remove') { <p>Dein Konto bleibt bestehen. Ohne E-Mail-Adresse ist keine Wiederherstellung per E-Mail möglich.</p> }
                        @case ('protect') { <p>Für Änderungen und das Entfernen brauchst du künftig auch einen Code aus deinem Postfach. Ohne Zugriff kannst du diesen Schutz nicht abschalten.</p> }
                        @case ('relax') { <p>Nach der Bestätigung per E-Mail genügt zum Ändern oder Entfernen dein Passwort.</p> }
                    }
                    @if (info.protected && task !== 'relax') { <p>Wir senden einen Code an {{ info.address }}.</p> }
                    <label for="email-password">Aktuelles Passwort</label>
                    <input appAccountUsername />
                    <input pInputText type="password" id="email-password" name="password" autocomplete="current-password"
                           [(ngModel)]="password" required [readonly]="busy()" />
                    <div class="glass-form-footer tracklist-footer"><div class="footer-row">
                        @if (info.address) {
                            <button class="action-tile" type="button" [disabled]="busy()" (click)="select(null)">Abbrechen</button>
                        }
                        <button class="action-tile" [class.footer-danger]="task === 'remove' && !info.protected"
                                [class.footer-primary]="task !== 'remove' || info.protected" type="submit" [disabled]="busy() || request.invalid">
                            {{ task === 'protect' ? 'Schutz aktivieren' : task === 'remove' && !info.protected ? 'Adresse entfernen' : 'Code senden' }}
                        </button>
                    </div></div>
                </form>
            } @else {
                <fieldset>
                    <legend>Schutz beim Ändern und Entfernen</legend>
                    <label><input type="radio" name="proof" [checked]="!info.protected" (change)="select('relax')" /> Nur Passwort</label>
                    <label><input type="radio" name="proof" [checked]="info.protected" (change)="select('protect')" /> Passwort + E-Mail-Code</label>
                    <label class="future"><input type="radio" disabled /> Passkey <small>Geplant</small></label>
                    <label class="future"><input type="radio" disabled /> TOTP <small>Geplant</small></label>
                </fieldset>
                <div class="glass-form-footer tracklist-footer"><div class="footer-row">
                    <button type="button" class="action-tile footer-danger" (click)="select('remove')">Entfernen</button>
                    <button type="button" class="action-tile footer-primary" (click)="select('request')">Adresse ändern</button>
                </div></div>
            }
        } @else if (!busy()) {
            <button class="action-tile" type="button" (click)="load()">Erneut laden</button>
        }
        <p role="status">{{ message() }}</p>
    `,
    styles: `
        :host { display: block; margin-top: .875rem; overflow-wrap: anywhere; }
        h3 { margin: 0 0 .625rem; }
        form, fieldset { display: grid; gap: .65rem; grid-template-columns: minmax(0, 1fr); }
        fieldset { min-width: 0; margin: .75rem 0; border: 0; padding: 0; gap: .5rem; }
        legend { padding: 0; margin-bottom: .65rem; font-weight: 600; }
        fieldset label {
            display: flex; align-items: center; gap: .65rem; min-height: 2.75rem;
            box-sizing: border-box; padding: .55rem .85rem; border-radius: 1rem;
            background: var(--glass-sheen); border: 1px solid var(--glass-line);
            box-shadow: var(--glass-highlight); cursor: pointer; text-align: start;
        }
        fieldset label:not(.future):hover { background-color: var(--glass-hover); }
        fieldset label:has(:checked) {
            background-color: var(--glass-selected); border-color: var(--action-primary); font-weight: 600;
        }
        fieldset label:has(:focus-visible) { outline: 2px solid var(--action-primary); outline-offset: 2px; }
        label.future { color: var(--glass-muted); cursor: not-allowed; }
        .future small { margin-inline-start: auto; background: var(--glass-hover); border-radius: 1rem; padding: .2rem .55rem; }
        input[type=radio] { flex: none; width: 1.125rem; height: 1.125rem; margin: 0; accent-color: var(--action-primary); }
        form input { width: 100%; min-width: 0; background: var(--glass-tile-background); border: 1px solid var(--glass-line); }
        form input:focus-visible { outline: 2px solid var(--action-primary); }
        .glass-form-footer { bottom: var(--account-footer-inset); margin-top: .5rem; width: 100%; }
        [role=status]:empty { display: none; }
        .footer-row { display: flex; flex-wrap: wrap; gap: .5rem; justify-content: flex-end; }
        .action-tile { padding: .7rem 1rem; white-space: normal; }
        p { margin: .5rem 0; }
    `,
})
export class AccountEmailComponent {
    private readonly http = inject(HttpClient);
    private readonly zone = inject(NgZone);
    private readonly destroy = inject(DestroyRef);
    private readonly url = '/api/auth/email';
    private timer?: number;
    readonly state = signal<EmailState | null>(null);
    readonly action = signal<Action | null>(null);
    readonly busy = signal(false);
    readonly message = signal('');
    readonly remaining = signal(0);
    email = '';
    code = '';
    password = '';

    ngOnInit(): void {
        this.destroy.onDestroy(() => window.clearInterval(this.timer));
        void this.load();
    }

    select(action: Action | null): void {
        this.email = this.password = this.code = '';
        this.message.set('');
        this.action.set(action);
    }

    private countdown(seconds: number): void {
        window.clearInterval(this.timer);
        this.remaining.set(seconds);
        if (!seconds || this.destroy.destroyed) return;
        const until = Date.now() + seconds * 1000;
        this.zone.runOutsideAngular(() => {
            this.timer = window.setInterval(() => {
                this.remaining.set(Math.max(0, Math.ceil((until - Date.now()) / 1000)));
                if (!this.remaining()) window.clearInterval(this.timer);
            }, 1000);
        });
    }

    async load(notice = ''): Promise<void> {
        this.busy.set(true);
        this.state.set(null);
        this.message.set('Adresse wird geladen …');
        try {
            const info = await firstValueFrom(this.http.get<EmailState>(this.url));
            this.state.set(info);
            this.select(info.address ? null : 'request');
            this.countdown(info.retryAfter);
            this.message.set(notice);
        } catch {
            this.message.set('Adresse konnte nicht geladen werden.');
        } finally {
            this.busy.set(false);
        }
    }

    submit(action: Action, info: EmailState): void {
        if (!this.password || this.busy()) return;
        const password = this.password;
        this.password = '';
        if (action === 'request') {
            void this.post('request', { email: this.email.trim(), password });
        } else {
            void this.post('manage', { current: info.address, action, password });
        }
    }

    verify(purpose: Purpose): void {
        if (/^[0-9]{6}$/.test(this.code)) void this.post('verify', { code: this.code, purpose });
    }

    async post(endpoint: string, body: object): Promise<void> {
        if (this.busy() || (endpoint === 'resend' && this.remaining())) return;
        this.busy.set(true);
        this.message.set('');
        this.code = '';
        try {
            await firstValueFrom(this.http.post(this.url + '/' + endpoint, body));
        } catch (error) {
            const status = error instanceof HttpErrorResponse ? error.status : 0;
            if (status === 409 || status === 410) {
                return this.load(status === 410 ? 'Code nicht mehr gültig. Starte den Vorgang erneut.' : 'Der Vorgang hat sich geändert. Prüfe den aktuellen Stand.');
            }
            if (status === 429 && error instanceof HttpErrorResponse && this.state()?.purpose) {
                this.countdown(Number(error.headers.get('Retry-After')) || 60);
            }
            this.message.set(status === 403 ? 'Das Passwort stimmt nicht.' :
                status === 429 ? 'Zu viele Versuche. Bitte warte vor dem nächsten Versuch.' :
                status === 422 ? (endpoint === 'verify' ? 'Der Code stimmt nicht.' : 'Prüfe die E-Mail-Adresse.') :
                'Vorgang fehlgeschlagen. Bitte versuche es später erneut.');
            this.busy.set(false);
            return;
        }
        await this.load(endpoint === 'cancel' ? 'Vorgang abgebrochen.' : '');
    }
}
