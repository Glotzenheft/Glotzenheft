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

import { Component, inject, signal, viewChild } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { FormsModule, NgForm } from '@angular/forms';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { SelectModule } from '@openng/optimus-ui/select';
import { ToggleSwitchModule } from '@openng/optimus-ui/toggleswitch';
import { MessageService } from '@openng/optimus-ui/api';
import { passkeysSupported } from '../../core/auth/passkeys';
import { AccountUsernameDirective } from '../../core/auth/account-username.directive';
import { SiteService } from '../../core/settings/site.service';
import { AdminApi, Config, registrations } from './admin-api';

@Component({
    selector: 'app-admin-system',
    imports: [FormsModule, InputTextModule, SelectModule, ToggleSwitchModule, AccountUsernameDirective],
    templateUrl: './system.component.html',
})
export class SystemComponent {
    readonly api = inject(AdminApi);
    readonly data = this.api.read<Config>(() => 'system');
    private readonly site = inject(SiteService);
    readonly busy = signal(false);
    readonly error = signal('');
    private readonly toast = inject(MessageService);
    private readonly form = viewChild(NgForm);
    readonly supported = passkeysSupported();
    attempted: 'password' | 'passkey' | null = null;
    readonly modes = Object.entries(registrations).map(([value,label]) => ({value,label}));
    readonly durations = [5,10,15].map(value => ({value,label:value+' Minuten'}));
    readonly idleOptions = [15,30,60].map(value => ({value,label:value+' Minuten'}));
    readonly rememberOptions = [1,7,14,30].map(value => ({value,label:value===1 ? '1 Tag' : value+' Tage'}));
    private readonly http = inject(HttpClient);
    readonly mail = signal('');
    password = '';
    reason = '';

    async testMail() {
        this.mail.set('Versand läuft …');
        try {
            await firstValueFrom(this.http.post<void>('/api/dev/mail-test', {}, {timeout:8000}));
            this.mail.set('Der lokale SMTP-Server hat die Testmail angenommen.');
        } catch (error) { this.mail.set(this.api.message(error)); }
    }

    reload() {
        this.password = this.reason = '';
        const form = this.form();
        form?.resetForm({...form.value, reason:'', password:''});
        this.attempted = null;
        this.error.set('');
        this.data.reload();
    }

    private fail(detail: string) {
        this.error.set(detail);
        this.toast.add({severity:'error', summary:'Nicht gespeichert', detail});
    }

    async save(key = false) {
        if (!this.data.hasValue() || this.busy() || this.data.isLoading()) return;
        this.error.set('');
        this.attempted = key ? 'passkey' : 'password';
        const change = {...this.data.value().settings, reason:this.reason.trim()};
        if (!change.reason || (!key && !this.password)) {
            this.fail(key ? 'Bitte begründe die Änderung.' : 'Bitte begründe die Änderung und bestätige dein Passwort.');
            return;
        }
        this.busy.set(true);
        try {
            const auth = key ? {proof:await this.api.passkey('system/options', change)} : {password:this.password};
            await this.api.post('system', {...change, ...auth});
            this.reload();
            void this.site.refresh();
            this.toast.add({severity:'success', summary:'Systemeinstellungen gespeichert'});
        } catch (e) { this.fail(this.api.message(e)); }
        finally { this.password = ''; this.busy.set(false); }
    }
}
