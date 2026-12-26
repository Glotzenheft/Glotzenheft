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

import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MessageService } from '@openng/optimus-ui/api';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { ConfirmActionService } from '../../core/auth/confirm-action.service';
import { CheckboxModule } from '@openng/optimus-ui/checkbox';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { PasswordModule } from '@openng/optimus-ui/password';
import { firstValueFrom } from 'rxjs';
import { sessionHint } from '../../core/auth/session-hint';
import { AUTHENTICATION_URLS, LEGAL_URLS, SIDEBAR_OPTION_URLS, TMDB_SIDEBAR_URLS } from '../../core/constants/urls.constants';
import { SfwService } from '../../core/settings/sfw.service';
import { UC_IsValidUserName } from '../../core/use-cases/security/check-valid-user-name.use-case';
import { UC_DeleteUserAccount } from '../../core/use-cases/user/delete-user-account.use-case';
import { UC_LogoutOfAccount } from '../../core/use-cases/user/log-out-of-account.use-case';
import { UC_LoginIntoAccount } from '../../core/use-cases/user/login-into-account.use-case';
import { UC_RegisterAccount } from '../../core/use-cases/user/register-account.use-case';
import { UC_ResetPassword } from '../../core/use-cases/user/reset-password.use-case';

const titles = {
    login: 'Einloggen',
    register: 'Registrieren',
    change: 'Passwort ändern',
    delete: 'Konto löschen',
};

@Component({
    selector: 'app-account-form',
    host: { '(document:keydown.escape)': 'confirming() && cancelConfirmation()' },
    imports: [FormsModule, RouterLink, InputTextModule, PasswordModule, CheckboxModule, DialogModule],
    providers: [UC_IsValidUserName, UC_LoginIntoAccount, UC_RegisterAccount, UC_ResetPassword, UC_DeleteUserAccount, UC_LogoutOfAccount],
    templateUrl: './account-form.component.html',
})
export class AccountFormComponent {
    readonly mode = input.required<keyof typeof titles>();
    readonly title = computed(() => titles[this.mode()]);
    readonly guest = computed(() => this.mode() === 'login' || this.mode() === 'register');
    readonly createsPassword = computed(() => this.mode() === 'register' || this.mode() === 'change');
    readonly confirming = signal(false);
    private readonly confirmation = inject(ConfirmActionService);
    private readonly destroyRef = inject(DestroyRef);
    readonly busy = signal(false);
    readonly error = signal('');
    readonly auth = AUTHENTICATION_URLS;
    readonly terms = LEGAL_URLS.terms;
    readonly settings = SIDEBAR_OPTION_URLS.settings;

    private readonly router = inject(Router);
    private readonly messages = inject(MessageService);
    private readonly sfw = inject(SfwService);
    private readonly validName = inject(UC_IsValidUserName);
    private readonly login = inject(UC_LoginIntoAccount);
    private readonly register = inject(UC_RegisterAccount);
    private readonly change = inject(UC_ResetPassword);
    private readonly remove = inject(UC_DeleteUserAccount);
    private readonly logout = inject(UC_LogoutOfAccount);

    username = '';
    current = '';
    password = '';
    repeat = '';
    accepted = false;
    remember = false;

    private validate(): string {
        if (this.guest() && !this.username.trim()) return 'Bitte gib deinen Nutzernamen ein.';
        if (this.mode() === 'register' && !this.validName.execute(this.username)) {
            return 'Verwende im Nutzernamen nur Buchstaben, Zahlen und Unterstriche.';
        }
        if (this.mode() === 'login' && !this.current) return 'Bitte gib dein aktuelles Passwort ein.';
        if (this.createsPassword()) {
            const length = Array.from(this.password).length;
            if (length < 15 || length > 128 || !this.password.trim()) {
                return 'Wähle ein Passwort mit 15 bis 128 Zeichen. Leerzeichen allein reichen nicht aus.';
            }
            if (this.password !== this.repeat) return 'Die Passwörter stimmen nicht überein.';
        }
        if (this.mode() === 'register' && !this.accepted) return 'Bitte akzeptiere die Nutzungsbedingungen.';
        if (this.mode() === 'delete' && !this.accepted) return 'Bitte bestätige die endgültige Löschung.';
        return '';
    }

    cancelConfirmation(): void {
        if (this.busy()) return;
        this.current = '';
        this.error.set('');
        this.confirming.set(false);
    }

    async submit(fromDialog = false): Promise<void> {
        if (this.busy() || fromDialog !== this.confirming()) return;
        this.error.set(this.validate());
        if (this.error()) return;
        if (!this.guest() && !fromDialog) {
            this.confirming.set(true);
            return;
        }
        if (fromDialog && !this.current) {
            this.error.set('Bitte gib dein aktuelles Passwort ein.');
            return;
        }
        this.busy.set(true);
        try {
            const mode = this.mode();
            if (mode === 'login') {
                await firstValueFrom(this.login.execute({
                    username: this.username, password: this.current, remember: this.remember,
                }));
                const hint = sessionHint();
                await this.sfw.load();
                if (hint && sessionHint() === hint) await this.router.navigateByUrl('/' + TMDB_SIDEBAR_URLS.dashboard);
                return;
            }

            if (mode === 'register') {
                await firstValueFrom(this.register.execute({
                    username: this.username, password: this.password, terms_accepted: this.accepted,
                }));
            } else {
                const hint = sessionHint();
                const proof = this.confirmation.confirm(mode === 'delete' ? 'delete_account' : 'change_password', this.current);
                this.current = '';
                await proof;
                if (this.destroyRef.destroyed || sessionHint() !== hint || this.mode() !== mode) return;
                const operation = mode === 'delete'
                    ? this.remove.execute({ confirm_deletion: true })
                    : this.change.execute({ new_password: this.password });
                if (operation) {
                    await firstValueFrom(operation);
                    if (sessionHint() !== hint) return;
                    this.confirming.set(false);
                    this.logout.execute();
                } else {
                    await this.router.navigateByUrl('/' + this.auth.logIn);
                    return;
                }
            }

            const success = {
                register: 'Konto erstellt. Du kannst dich jetzt einloggen.',
                change: 'Passwort geändert. Melde dich mit deinem neuen Passwort an.',
                delete: 'Dein Konto wurde gelöscht.',
            };
            this.messages.add({ severity: 'success', summary: success[mode] });
            await this.router.navigateByUrl('/' + this.auth.logIn, { replaceUrl: true });
        } catch (error) {
            this.error.set(this.errorMessage(error));
        } finally {
            this.busy.set(false);
        }
    }

    private errorMessage(error: unknown): string {
        if (error instanceof HttpErrorResponse) {
            if (error.status === 403 && error.error?.error === 'reauthentication_required') {
                return 'Die Bestätigung ist abgelaufen. Bitte gib dein Passwort erneut ein.';
            }
            switch (error.status) {
                case 0: return 'Der Server ist nicht erreichbar. Bitte prüfe deine Verbindung.';
                case 401: return 'Nutzername oder Passwort ist falsch.';
                case 403: return error.error?.error === 'Invalid CSRF token'
                    ? 'Der Sicherheitscode der Anfrage ist ungültig. Bitte erlaube Cookies und lade die Seite neu.'
                    : 'Das aktuelle Passwort ist falsch.';
                case 409: return 'Dieser Nutzername ist bereits vergeben.';
                case 422: return 'Bitte überprüfe deine Eingaben.';
                case 429: {
                    const seconds = Number(error.headers.get('Retry-After'));
                    return seconds > 0
                        ? `Zu viele Versuche. Bitte warte noch ${seconds} Sekunden.`
                        : 'Zu viele Versuche. Bitte versuche es später erneut.';
                }
            }
        }
        return 'Die Anfrage ist fehlgeschlagen. Bitte versuche es erneut.';
    }
}
