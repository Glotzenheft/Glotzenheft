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
import { passkeysSupported, passkeyProof, PasskeyOptions } from '../../core/auth/passkeys';
import { Component, computed, DestroyRef, inject, input, NgZone, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MessageService } from '@openng/optimus-ui/api';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { ConfirmActionService } from '../../core/auth/confirm-action.service';
import { AccountUsernameDirective } from '../../core/auth/account-username.directive';
import { CheckboxModule } from '@openng/optimus-ui/checkbox';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { PasswordModule } from '@openng/optimus-ui/password';
import { TooltipModule } from '@openng/optimus-ui/tooltip';
import { firstValueFrom } from 'rxjs';
import { sessionHint } from '../../core/auth/session-hint';
import { AUTHENTICATION_URLS, LEGAL_URLS, SIDEBAR_OPTION_URLS, TMDB_SIDEBAR_URLS } from '../../core/constants/urls.constants';
import { SfwService } from '../../core/settings/sfw.service';
import { SiteService } from '../../core/settings/site.service';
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
    imports: [FormsModule, RouterLink, InputTextModule, PasswordModule, CheckboxModule, DialogModule, TooltipModule, AccountUsernameDirective],
    providers: [UC_IsValidUserName, UC_LoginIntoAccount, UC_RegisterAccount, UC_ResetPassword, UC_DeleteUserAccount, UC_LogoutOfAccount],
    templateUrl: './account-form.component.html',
})
export class AccountFormComponent {
    readonly mode = input.required<keyof typeof titles>();
    readonly title = computed(() => titles[this.mode()]);
    readonly guest = computed(() => this.mode() === 'login' || this.mode() === 'register');
    readonly site = inject(SiteService).info;
    readonly needsEmail = computed(() => ['invite','verified'].includes(this.site().registration));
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
    private readonly http = inject(HttpClient);
    readonly passkeysSupported = passkeysSupported;
    private readonly register = inject(UC_RegisterAccount);
    private readonly change = inject(UC_ResetPassword);
    private readonly remove = inject(UC_DeleteUserAccount);
    private readonly logout = inject(UC_LogoutOfAccount);

    username = '';
    email = '';
    code = '';
    readonly challenge = signal('');
    readonly loginChallenge = signal('');
    readonly useRecovery = signal(false);
    readonly notice = signal('');
    readonly resendSeconds = signal(0);
    private readonly zone = inject(NgZone);
    private resendTimer?: ReturnType<typeof setInterval>;

    constructor() {
        this.destroyRef.onDestroy(() => clearInterval(this.resendTimer));
    }

    private startCooldown(seconds = 60): void {
        clearInterval(this.resendTimer);
        const until = Date.now() + seconds * 1000;
        this.resendSeconds.set(seconds);
        this.resendTimer = this.zone.runOutsideAngular(() => setInterval(() => {
            const remaining = Math.max(0, Math.ceil((until - Date.now()) / 1000));
            this.zone.run(() => this.resendSeconds.set(remaining));
            if (!remaining) clearInterval(this.resendTimer);
        }, 1000));
    }
    current = '';
    password = '';
    repeat = '';
    accepted = false;
    remember = false;

    private validate(): string {
        if (this.mode() === 'login' && this.loginChallenge()) {
            const code = this.code.trim();
            if (this.useRecovery()) {
                return /^[a-f0-9]{20}$/i.test(code.replace(/[- ]/g, '')) ? '' : 'Gib einen vollständigen Wiederherstellungscode ein.';
            }
            return /^[0-9]{6}$/.test(code) ? '' : 'Gib den sechsstelligen Code aus deiner App ein.';
        }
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
        if (this.mode() === 'register' && this.needsEmail() && !this.email.trim()) return 'Bitte gib eine E-Mail-Adresse ein.';
        if (this.mode() === 'register' && this.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email.trim())) {
            return 'Bitte gib eine gültige E-Mail-Adresse ein.';
        }
        if (this.mode() === 'delete' && !this.accepted) return 'Bitte bestätige die endgültige Löschung.';
        return '';
    }

    resetFactor(back = false): void {
        if (this.busy()) return;
        this.code = '';
        this.error.set('');
        this.useRecovery.set(!back && !this.useRecovery());
        if (back) this.loginChallenge.set('');
    }

    cancelConfirmation(): void {
        if (this.busy()) return;
        this.current = '';
        this.error.set('');
        this.confirming.set(false);
    }

    editRegistration(): void {
        clearInterval(this.resendTimer);
        this.resendSeconds.set(0);
        this.challenge.set('');
        this.code = '';
        this.error.set('');
        this.notice.set('');
    }

    async confirmRegistration(resend = false): Promise<void> {
        const challenge = this.challenge();
        if (this.busy() || !challenge || this.mode() !== 'register' || (resend && this.resendSeconds())) return;
        this.notice.set('');
        this.error.set('');
        if (!resend && !/^[0-9]{6}$/.test(this.code)) {
            this.error.set('Gib den sechsstelligen Code ein.');
            return;
        }
        this.busy.set(true);
        try {
            await firstValueFrom(this.register.confirm(resend ? { challenge, resend: true } : { challenge, code: this.code }));
            if (this.destroyRef.destroyed) return;
            if (resend) {
                this.startCooldown();
                this.notice.set('Neuer Code angefordert. Der bisherige Code ist nicht mehr gültig.');
                return;
            }
            this.editRegistration();
            this.messages.add({ severity: 'success', summary: 'Konto erstellt. Du kannst dich jetzt einloggen.' });
            await this.router.navigateByUrl('/' + this.auth.logIn, { replaceUrl: true });
        } catch (error) {
            const status = error instanceof HttpErrorResponse ? error.status : 0;
            if (resend && error instanceof HttpErrorResponse && status === 429 && !this.destroyRef.destroyed) {
                this.startCooldown(Number(error.headers.get('Retry-After')) || 60);
            }
            if (status === 410 || status === 409) this.editRegistration();
            this.error.set(status === 410 ? 'Der Code ist nicht mehr gültig. Starte die Registrierung erneut.' :
                status === 422 ? 'Der Code stimmt nicht.' : this.errorMessage(error));
        } finally {
            this.code = '';
            this.busy.set(false);
        }
    }

    private async passkeyLogin() {
        const start = await firstValueFrom(this.http.post<PasskeyOptions<PublicKeyCredentialRequestOptionsJSON>>(
            '/api/login/passkey/options', {}));
        const credential = await navigator.credentials.get({
            publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(start.options),
        });
        if (this.destroyRef.destroyed) throw new DOMException('Cancelled', 'AbortError');
        return { ...passkeyProof(start.token, credential), remember: this.remember };
    }

    async submit(fromDialog = false, passkey = false): Promise<void> {
        if (this.busy() || fromDialog !== this.confirming()) return;
        if (this.challenge() && this.mode() === 'register') return this.confirmRegistration();
        this.error.set(passkey ? '' : this.validate());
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
                const challenge = this.loginChallenge();
                const result = await firstValueFrom(this.login.execute(passkey ? await this.passkeyLogin() :
                    challenge ? { challenge, code: this.code.trim() } : {
                    username: this.username, password: this.current, remember: this.remember,
                }));
                this.current = this.code = '';
                if ('challenge' in result) {
                    this.loginChallenge.set(result.challenge);
                    return;
                }
                this.loginChallenge.set('');
                const hint = sessionHint();
                if (!this.site().maintenance) await this.sfw.load();
                const admin = this.site().maintenance || this.router.parseUrl(this.router.url).queryParams['admin'] === '1';
                if (hint && sessionHint() === hint) await this.router.navigateByUrl(admin ? '/admin' : '/' + TMDB_SIDEBAR_URLS.dashboard);
                return;
            }

            if (mode === 'register') {
                this.email = this.email.trim();
                const result = await firstValueFrom(this.register.execute({
                    ...(this.email ? { email: this.email } : {}),
                    username: this.username, password: this.password, terms_accepted: this.accepted,
                }));
                this.password = this.repeat = '';
                if (this.destroyRef.destroyed) return;
                if ('challenge' in result) {
                    this.challenge.set(result.challenge);
                    this.startCooldown();
                } else {
                    this.messages.add({ severity: 'success', summary: 'Konto erstellt. Du kannst dich jetzt einloggen.' });
                    await this.router.navigateByUrl('/' + this.auth.logIn, { replaceUrl: true });
                }
                return;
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
                change: 'Passwort geändert. Melde dich mit deinem neuen Passwort an.',
                delete: 'Dein Konto wurde gelöscht.',
            };
            this.messages.add({ severity: 'success', summary: success[mode] });
            await this.router.navigateByUrl('/' + this.auth.logIn, { replaceUrl: true });
        } catch (error) {
            if (passkey && (!(error instanceof HttpErrorResponse) || error.status === 401)) {
                this.error.set('Passkey-Anmeldung abgebrochen oder fehlgeschlagen. Versuche es erneut oder nutze dein Passwort.');
                return;
            }
            if (this.loginChallenge()) {
                this.code = '';
                if (error instanceof HttpErrorResponse && error.status === 401) {
                    this.error.set('Code ungültig oder bereits verwendet. Prüfe den nächsten Code. Nach fünf Minuten musst du die Anmeldung neu starten.');
                    return;
                }
            }
            this.error.set(this.errorMessage(error));
        } finally {
            this.busy.set(false);
        }
    }

    private errorMessage(error: unknown): string {
        if (error instanceof HttpErrorResponse) {
            if (error.status === 403 && error.error?.error === 'account_deactivated') {
                return 'Dein Konto ist deaktiviert. Bitte wende dich an die Administration, um es wieder aktivieren zu lassen.';
            }
            if (error.status === 403 && error.error?.error === 'account_suspended') {
                const {until, message} = error.error;
                const end = until ? new Intl.DateTimeFormat('de-DE', {
                    day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit',
                }).format(until * 1000) : '';
                const days = Math.max(1, Math.ceil((until * 1000 - Date.now()) / 86400000));
                const text = end ? 'Dein Konto ist bis zum ' + end + ' Uhr gesperrt (noch ' + days + (days === 1 ? ' Tag).' : ' Tage).')
                    : 'Dein Konto ist unbefristet gesperrt.';
                return message ? text + ' Grund: ' + message : text;
            }
            if (error.status === 403 && error.error?.error === 'reauthentication_required') {
                return 'Die Bestätigung ist abgelaufen. Bitte gib dein Passwort erneut ein.';
            }
            if (error.status === 403 && this.mode() === 'register') return 'Eine Registrierung ist mit diesen Angaben derzeit nicht möglich.';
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
