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

import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { CurrentAccountService } from '../../core/auth/current-account.service';
import { AdminComponent } from './admin.component';
import { OverviewComponent } from './overview.component';
import { PlansComponent } from './plans.component';
import { UsersComponent } from './users.component';
import { DetailComponent } from './detail.component';
import { SystemComponent } from './system.component';
import { AuditComponent } from './audit.component';

export const ADMIN_ROUTES: Routes = [{
    path: '',
    component: AdminComponent,
    canActivate: [() => inject(CurrentAccountService).account()?.roles.includes('ROLE_ADMIN') || inject(Router).parseUrl('/')],
    children: [
        {path: '', pathMatch: 'full', component: OverviewComponent, title: 'Administration'},
        {path: 'users', component: UsersComponent, title: 'Benutzerverwaltung'},
        {path: 'users/:id', component: DetailComponent, title: 'Benutzerkonto'},
        {path: 'plans', component: PlansComponent, title: 'Tarife und Funktionen'},
        {path: 'roles', component: OverviewComponent, data: {view: 'roles'}, title: 'Rollen'},
        {path: 'security', component: OverviewComponent, data: {view: 'security'}, title: 'Sicherheit'},
        {path: 'audit', component: AuditComponent, title: 'Adminprotokoll'},
        {path: 'system', component: SystemComponent, title: 'System'},
    ],
}];
