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

import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Routes } from '@angular/router';
import { UserStartComponent } from './user-start/user-start.component';
import { UserLayoutComponent } from './user-layout/user-layout.component';
import { AccountFormComponent } from '../../app/features/auth/account-form.component';
import { ROUTES_LIST } from '../../app/shared/variables/routes-list';
import { TMDB_SIDEBAR_PATHS } from "../../app/core/constants/paths.constants";

const userModuleRoutes: Routes = [
    {
        path: '',
        component: UserLayoutComponent,
        children: [
            {
                path: TMDB_SIDEBAR_PATHS.dashboard,
                component: UserStartComponent,
            },
            {
                path: ROUTES_LIST[13].shortUrl,
                component: AccountFormComponent,
                data: { mode: 'delete' },
            },
            {
                path: TMDB_SIDEBAR_PATHS.activities,
                loadChildren: () => import('../../app/features/the-movie-db/activities/activities.routes')
                    .then(m => m.ACTIVITIES_ROUTES),
            },
            {
                path: '',
                component: UserStartComponent,
            },
        ],
    },
];

@NgModule({
    declarations: [],
    imports: [
        CommonModule,
        RouterModule.forChild(userModuleRoutes),
    ],
})
export class UserModule {}
