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
import { Component, DestroyRef, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { AccountUsernameDirective } from '../../core/auth/account-username.directive';
import { CurrentAccountService } from '../../core/auth/current-account.service';
import { passkeysSupported } from '../../core/auth/passkeys';
import { labels } from '../settings/security-history.component';
import { accountDate, actions, AdminApi, Detail, statusNames } from './admin-api';
import { PlansComponent } from './plans.component';
import { AuditListComponent } from './audit.component';

@Component({
    imports: [PlansComponent, FormsModule, InputTextModule, DialogModule, AccountUsernameDirective, RouterLink, DatePipe, AuditListComponent],
    templateUrl: './detail.component.html',
})
export class DetailComponent {
    readonly id = input.required<string>();
    readonly account = inject(CurrentAccountService).account;
    readonly api = inject(AdminApi);
    readonly data = this.api.read<Detail>(() => 'users/'+Number(this.id()));
    readonly tabs = ['Übersicht','Tarif','Sicherheit','Geräte','Rollen','Verlauf'];
    readonly names = statusNames;
    readonly accountDate = accountDate;
    readonly events: Record<string,string> = labels;
    readonly actions = actions;
    readonly busy = signal(false);
    readonly message = signal('');
    readonly error = signal('');
    private readonly destroyRef = inject(DestroyRef);
    private readonly supported = passkeysSupported();
    attempted: 'password' | 'passkey' | null = null;
    tab = this.tabs[0];
    action = '';
    password = '';
    reason = '';
    publicMessage = '';
    device = '';
    days: number | null = 0;
    private target = '';

    get canUsePasskey(): boolean {
        return this.supported && ['suspend', 'deactivate', 'activate'].includes(this.action);
    }

    open(action: string, device = '') {
        this.target = this.id();
        this.action = action;
        this.attempted = null;
        this.device = device;
        this.days = 0;
        this.password = this.reason = this.publicMessage = '';
        this.message.set('');
        this.error.set('');
    }

    async submit(key = false) {
        if (this.busy() || !this.action || this.id() !== this.target || (key && !this.canUsePasskey)) return;
        this.attempted = key ? 'passkey' : 'password';
        if (!this.reason.trim() || (!key && !this.password)) {
            this.error.set(key ? 'Bitte gib eine interne Begründung ein.' : 'Bitte gib eine Begründung und dein Passwort ein.');
            return;
        }
        if (this.action === 'suspend' && (this.days === null || !Number.isInteger(this.days) || this.days < 0 || this.days > 365)) {
            this.error.set('Gib eine ganze Zahl von 0 bis 365 ein. 0 bedeutet unbefristet.');
            return;
        }
        const path = `users/${Number(this.target)}/actions` as const;
        const change = {
            action:this.action, reason:this.reason.trim(),
            ...(this.action === 'device' ? {device:this.device} : {}),
            ...(this.action === 'suspend' ? {days:this.days, message:this.publicMessage.trim()} : {}),
        };
        this.busy.set(true);
        this.error.set('');
        try {
            const auth = key ? {proof:await this.api.passkey(`${path}/options`, change)} : {password:this.password};
            if (this.destroyRef.destroyed || this.id() !== this.target || this.action !== change.action) return;
            await this.api.post(path, {...change, ...auth});
            if (this.destroyRef.destroyed) return;
            this.message.set(this.action === 'reset' ? 'Reset angefordert. Der Versand unterliegt den bestehenden Limits.' : 'Änderung gespeichert.');
            this.action = '';
            this.data.reload();
        } catch (e) { this.error.set(this.api.message(e)); }
        finally { this.password = ''; this.busy.set(false); }
    }
}
