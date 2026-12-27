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

import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { MetricGridComponent } from '../../shared/charts/metric-grid.component';
import { TimeSeriesComponent } from '../../shared/charts/time-series.component';
import { DistributionChartComponent } from '../../shared/charts/distribution-chart/distribution-chart.component';
import { AdminApi, Overview } from './admin-api';
import { AuditListComponent } from './audit.component';

@Component({
    imports: [RouterLink, DatePipe, MetricGridComponent, TimeSeriesComponent, DistributionChartComponent, AuditListComponent],
    templateUrl: './overview.component.html',
})
export class OverviewComponent {
    readonly view = input('dashboard');
    readonly data = inject(AdminApi).read<Overview>(() => 'dashboard');
    readonly failures: Record<string,string> = {
        password:'Falsches Passwort', factor:'Ungültiger oder bereits verwendeter zweiter Faktor',
        suspended:'Konto gesperrt', deactivated:'Konto deaktiviert', inactive:'Konto nicht aktiv',
    };
    readonly channels: Record<string,string> = {browser:'Browser',mobile:'Mobile App',passkey:'Passkey'};
    readonly rights: Record<string,string> = {
        ADMIN_ACCESS:'Übersicht öffnen', USER_VIEW:'Konten ansehen', USER_SUSPEND:'Kontostatus ändern',
        USER_MANAGE_ROLES:'Rollen vergeben und entziehen', USER_REVOKE_SESSIONS:'Geräte abmelden',
        USER_RECOVERY:'Passwort-Reset anfordern', AUDIT_VIEW:'Protokoll lesen', SYSTEM_MANAGE:'System verwalten',
    };
    private readonly counts = computed(() => this.data.value()?.counts ?? {});
    readonly metrics = computed(() => (this.view() === 'security' ? [
        ['mfa','Mit Authenticator','shield'], ['passkeys','Mit Passkey','key'], ['verified','E-Mail bestätigt','envelope'],
        ['browser','Browsersitzungen','desktop'], ['mobile','Mobile Sitzungen','mobile'], ['failed','Fehlanmeldungen · 24 h','exclamation-triangle'],
    ] : [
        ['total','Konten','users'], ['active','Aktiv','check-circle'], ['suspended','Gesperrt','ban'],
        ['week','Neu · 7 Tage','calendar'], ['month','Neu · 30 Tage','calendar-plus'],
    ]).map(([key,label,icon]) => ({label,icon,value:this.counts()[key]})));
    readonly library = computed(() => [
        ['tracklists','Tracklisten','list'], ['movies','Filme','video'], ['shows','Serien','tv'],
        ['browser','Browser','desktop'], ['mobile','Mobil','mobile'],
    ].map(([key,label,icon]) => ({label,icon,value:this.counts()[key]})));
    readonly points = computed(() => Object.entries(this.data.value()?.series ?? {}).map(([day,value]) =>
        ({label:day.split('-').reverse().join('.'),value})));
    readonly entries = computed(() => {
        const c = this.counts();
        return [
            {key:'active',name:'Aktiv',value:c['active'],color:'#18bf89'},
            {key:'suspended',name:'Gesperrt',value:c['suspended'],color:'#ed795d'},
            {key:'deactivated',name:'Deaktiviert',value:c['deactivated'],color:'#8a95b5'},
            {key:'pending_verification',name:'Ausstehend',value:c['total']-c['active']-c['suspended']-c['deactivated'],color:'#d6a23b'},
        ].filter(item => item.value > 0);
    });
}
