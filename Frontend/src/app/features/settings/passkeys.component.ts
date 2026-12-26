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
import { Component, DestroyRef, DOCUMENT, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { ToggleSwitch } from '@openng/optimus-ui/toggleswitch';
import { AccountUsernameDirective } from '../../core/auth/account-username.directive';
import { firstValueFrom } from 'rxjs';
import { passkeyProof, PasskeyOptions, passkeysSupported } from '../../core/auth/passkeys';

interface Key { id: string; label: string }
interface Status { keys: Key[]; mfa: boolean; requirePasskeyCode: boolean }
type Action = Key | 'add' | 'policy';

@Component({
    selector: 'app-passkeys',
    imports: [FormsModule, DialogModule, InputTextModule, ToggleSwitch, AccountUsernameDirective],
    templateUrl: './passkeys.component.html',
    styleUrl: './passkeys.component.css',
})
export class PasskeysComponent {
    private readonly http = inject(HttpClient);
    private readonly destroyRef = inject(DestroyRef);
    private readonly document = inject(DOCUMENT);
    private readonly url = '/api/auth/passkeys';
    readonly closed = output<void>();
    readonly supported = passkeysSupported();
    readonly state = signal<Status | null>(null);
    readonly action = signal<Action | null>(null);
    readonly busy = signal(false);
    readonly error = signal('');
    readonly notice = signal('');
    readonly attempted = signal(false);
    label = '';
    password = '';
    code = '';

    get firstMissing(): string | null {
        if (this.action() === 'add' && !this.label.trim()) return 'pk-name';
        if (!this.password) return 'pk-password';
        return this.state()?.mfa && !this.code.trim() ? 'pk-code' : null;
    }

    ngOnInit(): void { void this.load(); }

    async load(): Promise<void> {
        this.busy.set(true);
        this.error.set('');
        try {
            this.state.set(await firstValueFrom(this.http.get<Status>(this.url)));
        } catch {
            this.state.set(null);
            this.error.set('Passkeys konnten nicht geladen werden.');
        } finally {
            this.busy.set(false);
        }
    }

    select(action: Action | null): void {
        this.attempted.set(false);
        this.error.set('');
        this.notice.set('');
        this.label = this.password = this.code = '';
        this.action.set(action);
    }

    async submit(): Promise<void> {
        const action = this.action();
        if (!action || this.busy()) return;
        this.error.set('');
        const missing = this.firstMissing;
        if (missing) {
            this.attempted.set(true);
            this.document.getElementById(missing)?.focus();
            return;
        }
        this.attempted.set(false);
        this.busy.set(true);
        const proof = { password: this.password, code: this.code.trim() };
        this.password = this.code = '';
        try {
            if (action === 'add') {
                const start = await firstValueFrom(this.http.post<PasskeyOptions<PublicKeyCredentialCreationOptionsJSON>>(
                    this.url + '/manage', { ...proof, label: this.label.trim() }));
                if (this.destroyRef.destroyed) return;
                const key = await navigator.credentials.create({
                    publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(start.options),
                });
                if (this.destroyRef.destroyed) return;
                await firstValueFrom(this.http.post(this.url + '/confirm', passkeyProof(start.token, key)));
            } else if (action === 'policy') {
                await firstValueFrom(this.http.post(this.url + '/manage', {
                    ...proof, requirePasskeyCode: !this.state()?.requirePasskeyCode,
                }));
            } else {
                await firstValueFrom(this.http.post(this.url + '/manage', { ...proof, remove: action.id }));
            }
            this.state.set(null);
            this.select(null);
            this.notice.set(action === 'policy' ? 'Anmeldeoption gespeichert.' :
                action === 'add' ? 'Passkey hinzugefügt.' : 'Passkey entfernt.');
            await this.load();
        } catch (error) {
            const status = error instanceof HttpErrorResponse ? error.status : 0;
            this.error.set(status === 403 ? 'Prüfe dein Passwort und gegebenenfalls einen frischen Code.' :
                status === 429 ? 'Zu viele Versuche. Warte kurz und versuche es erneut.' :
                status === 410 ? 'Die Anfrage ist abgelaufen. Beginne erneut.' :
                status === 409 || (error instanceof DOMException && error.name === 'InvalidStateError')
                    ? 'Der Passkey ist bereits registriert oder dein Konto wurde geändert.' :
                error instanceof DOMException ? 'Die Einrichtung wurde abgebrochen oder ist auf diesem Gerät nicht möglich.' :
                'Die Änderung ist fehlgeschlagen. Lade die Passkeys erneut.');
        } finally {
            this.busy.set(false);
        }
    }
}
