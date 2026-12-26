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
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { InputText } from '@openng/optimus-ui/inputtext';
import { firstValueFrom } from 'rxjs';

interface EmailState {
    address: string | null;
    pending: string | null;
}

@Component({
    selector: 'app-account-email',
    imports: [FormsModule, InputText],
    template: `
        <h3>{{ !address() && step() !== 'loading' ? 'E-Mail-Adresse verknüpfen' : 'E-Mail-Adresse' }}</h3>
        @if (address()) {
            <p>Bestätigt: <strong>{{ address() }}</strong></p>
        } @else if (step() === 'request') {
            <form #request="ngForm" (ngSubmit)="send()">
                <label for="account-email">E-Mail-Adresse</label>
                <input pInputText type="email" id="account-email" name="email" autocomplete="email"
                       [(ngModel)]="email" email required maxlength="254" [readonly]="busy()" />
                <label for="email-password">Aktuelles Passwort</label>
                <input pInputText type="password" id="email-password" name="password" autocomplete="current-password"
                       [(ngModel)]="password" required [readonly]="busy()" />
                <div class="glass-form-footer tracklist-footer"><div class="footer-row">
                    <button class="action-tile footer-primary" type="submit" [disabled]="busy() || request.invalid">
                        {{ busy() ? 'Wird gesendet …' : 'Code senden' }}
                    </button>
                </div></div>
            </form>
        } @else if (step() === 'verify') {
            <p>Wenn du <strong>{{ email }}</strong> verwenden kannst, erhältst du einen sechsstelligen Code.
                Er gilt zehn Minuten und verfällt nach fünf Fehlversuchen.</p>
            <form #verification="ngForm" (ngSubmit)="verify()">
                <label for="email-code">Bestätigungscode</label>
                <input pInputText id="email-code" name="code" inputmode="numeric" autocomplete="one-time-code"
                       [(ngModel)]="code" required pattern="[0-9]{6}" maxlength="6" [readonly]="busy()" />
                <div class="glass-form-footer tracklist-footer"><div class="footer-row">
                    <button class="action-tile" type="button" [disabled]="busy()" (click)="restart()">Neuer Code</button>
                    <button class="action-tile footer-primary" type="submit" [disabled]="busy() || verification.invalid">Bestätigen</button>
                </div></div>
            </form>
        } @else if (!busy()) {
            <button class="action-tile" type="button" (click)="load()">Erneut laden</button>
        }
        <p role="status">{{ message() }}</p>
    `,
    styles: `
        :host { display: block; margin-top: 1rem; overflow-wrap: anywhere; }
        form { display: grid; gap: .65rem; grid-template-columns: minmax(0, 1fr); }
        input { width: 100%; min-width: 0; background: var(--glass-tile-background); border: 1px solid var(--glass-line); }
        input:focus-visible { outline: 2px solid var(--action-primary); }
        .glass-form-footer { position: static; margin: .5rem 0; width: 100%; }
        .footer-row { display: flex; flex-wrap: wrap; gap: .5rem; justify-content: flex-end; }
        .action-tile { padding: .7rem 1rem; }
        p { margin: .5rem 0; }
    `,
})
export class AccountEmailComponent {
    private readonly http = inject(HttpClient);
    readonly step = signal<'loading' | 'request' | 'verify'>('loading');
    readonly address = signal<string | null>(null);
    readonly busy = signal(false);
    readonly message = signal('');
    email = '';
    code = '';
    password = '';

    ngOnInit(): void { void this.load(); }

    async load(): Promise<void> {
        if (this.busy()) return;
        this.busy.set(true);
        this.message.set('Adresse wird geladen …');
        try {
            const state = await firstValueFrom(this.http.get<EmailState>('/api/auth/email'));
            this.address.set(state.address);
            this.email = state.pending ?? '';
            this.step.set(state.pending ? 'verify' : 'request');
            this.message.set('');
        } catch {
            this.message.set('Adresse konnte nicht geladen werden.');
        } finally {
            this.busy.set(false);
        }
    }

    restart(): void {
        this.code = '';
        this.step.set('request');
        this.message.set('Bestätige dein Passwort erneut. Ein neuer Code ersetzt den bisherigen.');
    }

    async send(): Promise<void> {
        if (this.busy() || !this.email || !this.password) return;
        const password = this.password;
        this.password = '';
        this.busy.set(true);
        this.message.set('');
        try {
            await firstValueFrom(this.http.post('/api/auth/email/request', { email: this.email.trim(), password }));
            this.email = this.email.trim().toLowerCase();
            this.step.set('verify');
            this.message.set('Prüfe dein Postfach und den Spam-Ordner.');
        } catch (error) {
            const status = error instanceof HttpErrorResponse ? error.status : 0;
            this.message.set(status === 403 ? 'Das Passwort stimmt nicht.' :
                status === 429 ? 'Zu viele Versuche. Bitte warte vor dem nächsten Versuch.' :
                status === 422 ? 'Prüfe die E-Mail-Adresse.' : 'Versand fehlgeschlagen. Bitte versuche es später erneut.');
        } finally {
            this.busy.set(false);
        }
    }

    async verify(): Promise<void> {
        if (this.busy() || !/^[0-9]{6}$/.test(this.code)) return;
        this.busy.set(true);
        this.message.set('');
        try {
            await firstValueFrom(this.http.post('/api/auth/email/verify', { code: this.code }));
            this.step.set('loading');
        } catch (error) {
            const status = error instanceof HttpErrorResponse ? error.status : 0;
            if (status === 410) this.restart();
            this.message.set(status === 410 ? 'Code nicht mehr gültig. Fordere einen neuen an.' :
                status === 422 ? 'Der Code stimmt nicht.' : 'Bestätigung fehlgeschlagen. Bitte erneut versuchen.');
            return;
        } finally {
            this.code = '';
            this.busy.set(false);
        }
        await this.load();
    }
}
