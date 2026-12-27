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
import { Component, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { AccountUsernameDirective } from '../../core/auth/account-username.directive';
import { CurrentAccountService } from '../../core/auth/current-account.service';
import { firstValueFrom } from 'rxjs';

interface Status { enabled: boolean; remaining: number }
interface Setup { qr: string; secret: string; challenge: string }
type Action = 'enable' | 'replace' | 'renew' | 'disable';
type Result = Setup | { codes: string[] } | { enabled: false };

@Component({
    selector: 'app-mfa',
    imports: [FormsModule, DialogModule, InputTextModule, AccountUsernameDirective],
    templateUrl: './mfa.component.html',
    styleUrl: './mfa.component.css',
})
export class MfaComponent {
    readonly account = inject(CurrentAccountService).account;
    private readonly http = inject(HttpClient);
    private readonly url = '/api/auth/mfa';
    readonly closed = output<void>();
    readonly state = signal<Status | null>(null);
    readonly action = signal<Action | null>(null);
    readonly setup = signal<Setup | null>(null);
    readonly codes = signal<string[]>([]);
    readonly busy = signal(false);
    readonly error = signal('');
    readonly notice = signal('');
    readonly labels = {
        enable: 'Authenticator einrichten', replace: 'Authenticator wechseln',
        renew: 'Codes erneuern', disable: 'Deaktivieren',
    };
    password = '';
    code = '';

    ngOnInit(): void { void this.load(); }

    async load(): Promise<void> {
        this.busy.set(true);
        this.error.set('');
        try {
            this.state.set(await firstValueFrom(this.http.get<Status>(this.url)));
        } catch {
            this.error.set('Der aktuelle Schutz konnte nicht geladen werden.');
        } finally {
            this.busy.set(false);
        }
    }

    select(action: Action | null): void {
        this.password = this.code = '';
        this.error.set('');
        this.notice.set('');
        this.setup.set(null);
        this.action.set(action);
    }

    async submit(): Promise<void> {
        const setup = this.setup();
        const action = this.action();
        if (this.busy() || !action) return;
        if (setup ? !/^[0-9]{6}$/.test(this.code.trim()) :
            (!this.password || (this.state()?.enabled && !this.code.trim()))) {
            this.error.set('Bitte fülle alle Felder vollständig aus.');
            return;
        }
        const body = setup ? { challenge: setup.challenge, code: this.code.trim() } :
            { action, password: this.password, code: this.code.trim() };
        this.password = this.code = '';
        this.busy.set(true);
        this.error.set('');
        try {
            const result = await firstValueFrom(this.http.post<Result>(this.url + (setup ? '/confirm' : '/manage'), body));
            if ('challenge' in result) {
                this.setup.set(result);
                return;
            }
            this.select(null);
            if ('codes' in result) {
                this.codes.set(result.codes);
                this.state.set({ enabled: true, remaining: result.codes.length });
            } else {
                this.state.set({ enabled: false, remaining: 0 });
                this.notice.set('Die Zwei-Faktor-Anmeldung ist deaktiviert.');
            }
        } catch (error) {
            const status = error instanceof HttpErrorResponse ? error.status : 0;
            if (status === 410 || status === 409) {
                this.select(null);
                await this.load();
                this.error.set('Der Vorgang ist nicht mehr aktuell. Bitte starte erneut.');
                return;
            }
            this.error.set(status === 403 ? 'Passwort oder Code ungültig. Verwende einen noch nicht benutzten Code.' :
                status === 422 ? 'Prüfe den Code und die Uhrzeit deines Geräts.' :
                status === 429 ? 'Zu viele Versuche. Bitte warte eine Minute.' :
                'Der Vorgang konnte nicht bestätigt werden. Prüfe den Status, bevor du fortfährst.');
        } finally {
            this.busy.set(false);
        }
    }

    download(): void {
        if (!this.codes().length) return;
        const file = new Blob(['Glotzenheft: Wiederherstellungscodes\n\n' + this.codes().join('\n') + '\n'], { type: 'text/plain' });
        const url = URL.createObjectURL(file);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'Glotzenheft-Wiederherstellungscodes.txt';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
}
