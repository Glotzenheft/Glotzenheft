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

import { Component, computed, DestroyRef, effect, inject, NgZone, signal, ViewEncapsulation } from '@angular/core';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { AccountUsernameDirective } from '../../core/auth/account-username.directive';
import { passkeysSupported } from '../../core/auth/passkeys';
import { AdminApi } from './admin-api';

@Component({
    selector: 'app-admin',
    imports: [RouterLink, RouterLinkActive, RouterOutlet, FormsModule, ReactiveFormsModule, DialogModule, InputTextModule, AccountUsernameDirective],
    providers: [AdminApi],
    templateUrl: './admin.component.html',
    styleUrl: './admin.component.css',
    encapsulation: ViewEncapsulation.None,
    host: {class: 'admin-area', '(document:visibilitychange)': 'onVisibility()'},
})
export class AdminComponent {
    readonly api = inject(AdminApi);
    readonly busy = signal(false);
    readonly error = signal('');
    readonly now = signal(Math.floor(Date.now()/1000));
    readonly remaining = computed(() => Math.max(0, this.api.until() - this.now()));
    readonly clock = computed(() => Math.floor(this.remaining()/60) + ':' + String(this.remaining()%60).padStart(2,'0'));
    readonly supported = passkeysSupported();
    readonly pages = [
        ['', 'Übersicht', 'chart-line'], ['/users', 'Benutzer', 'users'], ['/plans', 'Tarife', 'tags'], ['/roles', 'Rollen', 'shield'],
        ['/security', 'Sicherheit', 'lock'], ['/audit', 'Protokoll', 'history'], ['/system', 'System', 'cog'],
    ];
    renewing = false;
    readonly renewalPassword = new FormControl('', {nonNullable:true});
    readonly renewalError = signal('');
    password = '';
    passwordAttempt = false;
    code = '';
    private request = 0;

    constructor() {
        const timer = inject(NgZone).runOutsideAngular(() => setInterval(() => this.now.set(Math.floor(Date.now()/1000)), 1000));
        inject(DestroyRef).onDestroy(() => clearInterval(timer));
        effect(() => {
            if (!this.remaining()) this.closeRenewal();
        });
        void this.check();
    }

    onVisibility() {
        if (!document.hidden) {
            this.now.set(Math.floor(Date.now()/1000));
            void this.check();
        }
    }

    async check() {
        if (this.busy()) return;
        const id = ++this.request;
        try {
            const result = await this.api.access();
            if (id === this.request) this.api.until.set(result.until);
        } catch {
            if (id === this.request) this.api.until.set(0);
        }
    }

    async unlock(key = false) {
        if (this.busy()) return;
        this.passwordAttempt = !key;
        if (!key && (!this.password || !/^\d{6}$/.test(this.code))) {
            this.error.set('Bitte gib dein Passwort und einen aktuellen Nachweis ein.');
            return;
        }
        ++this.request;
        this.busy.set(true);
        this.error.set('');
        try {
            const body = key ? {proof:await this.api.passkey('options')} : {password:this.password, code:this.code};
            const result = await this.api.post<{until:number}>('unlock', body);
            this.api.until.set(result.until);
        } catch (e) {
            this.error.set(e instanceof DOMException ? 'Passkey-Bestätigung abgebrochen.' : this.api.message(e));
        } finally {
            this.password = this.code = '';
            this.busy.set(false);
        }
    }

    closeRenewal() {
        this.renewing = false;
        this.renewalPassword.reset();
        this.renewalError.set('');
    }

    async renew(key = false) {
        if (this.busy() || !this.remaining() || !this.renewing) return;
        if (!key && !this.renewalPassword.value) {
            this.renewalError.set('Bitte gib dein Passwort ein.');
            return;
        }
        ++this.request;
        this.busy.set(true);
        this.renewalError.set('');
        try {
            const body = key ? {proof:await this.api.passkey('renew/options')} : {password:this.renewalPassword.value};
            if (!this.remaining()) return;
            const result = await this.api.post<{until:number}>('renew', body);
            this.now.set(Math.floor(Date.now()/1000));
            this.api.until.set(result.until);
            this.closeRenewal();
        } catch (e) {
            this.renewalPassword.reset();
            if (this.remaining()) this.renewalError.set(this.api.message(e));
        } finally {
            this.busy.set(false);
            if (this.renewalError() && this.remaining()) void this.check();
        }
    }

    async lock() {
        ++this.request;
        this.busy.set(true);
        this.api.until.set(0);
        this.error.set('');
        try { await this.api.post('lock', {}); }
        catch { this.error.set('Sperre nicht bestätigt. Bitte melde dich sicherheitshalber ab.'); }
        finally { this.busy.set(false); }
    }
}
