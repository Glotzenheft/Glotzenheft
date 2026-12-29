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

import type { SettingsComponent } from './features/settings/settings.component';
import { Routes } from '@angular/router';
import { WelcomeComponent } from './features/welcome/welcome.component';
import { AccountFormComponent } from './features/auth/account-form.component';
import { PasswordRecoveryComponent } from './features/auth/password-recovery.component';
import { authGuard } from './core/auth/auth.guard';
import { ImpressumComponent } from '../features/footerCOMPONENTS/impressum/impressum.component';
import { AboutComponent } from '../features/footerCOMPONENTS/about/about.component';
import { PrivacyPolicyComponent } from '../features/footerCOMPONENTS/privacy-policy/privacy-policy.component';
import { AgbComponent } from '../features/footerCOMPONENTS/agb/agb.component';
import {
    AUTHENTICATION_URLS,
    LEGAL_URLS,
    ROOT_URLS,
    SIDEBAR_OPTION_URLS, MEDIA_URLS, MEDIA_SEARCH_URL,
} from "./core/constants/urls.constants";
import { FeatureAreaComponent, featureGuard, UnavailableFeatureComponent } from './shared/feature-area.component';
import { TMDB_SIDEBAR_PATHS } from "./core/constants/paths.constants";

export const routes: Routes = [
    {path:'feature/:key',component:UnavailableFeatureComponent,canActivate:[authGuard],title:'Funktionszugang'},
    {
        // 0
        path: ROOT_URLS.home,
        component: WelcomeComponent,
    },
    {
        // 1
        path: AUTHENTICATION_URLS.logIn,
        component: AccountFormComponent,
        data: { mode: 'login' },
        canActivate: [authGuard],
        title: 'Einloggen',
    },
    {
        path: AUTHENTICATION_URLS.forgot,
        component: PasswordRecoveryComponent,
        title: 'Passwort vergessen',
    },
    {
        path: AUTHENTICATION_URLS.recover,
        component: PasswordRecoveryComponent,
        data: { recoveryLink: true },
        title: 'Passwort zurücksetzen',
    },
    {
        // 2
        path: AUTHENTICATION_URLS.register,
        component: AccountFormComponent,
        data: { mode: 'register' },
        canActivate: [authGuard],
        title: 'Registrieren',
    },
    {
        // 3
        path: AUTHENTICATION_URLS.resetPassword,
        component: AccountFormComponent,
        data: { mode: 'change' },
        canActivate: [authGuard],
        title: 'Passwort ändern',
    },
    {
        // 4
        path: TMDB_SIDEBAR_PATHS.base,
        component: FeatureAreaComponent,
        canActivateChild: [featureGuard],
        loadChildren: () => import('../app/features/the-movie-db/tmdb.routes')
            .then(m => m.TMDB_ROUTES),
        canActivate: [authGuard],
    },
    {
        path: MEDIA_SEARCH_URL,
        component: FeatureAreaComponent,
        children: [{path:'', loadComponent: () => import('./features/the-movie-db/media-search/media-search.component')
            .then(m => m.MediaSearchComponent)}],
        canActivate: [authGuard],
        title: 'Suche',
    },
    {
        // 5
        path: MEDIA_URLS.baseUrl,
        component: FeatureAreaComponent,
        canActivateChild: [featureGuard],
        loadChildren: () =>
            import('../features/media/media.module').then(
                (module) => module.MediaModule,
            ),
        canActivate: [authGuard],
    },
    {
        // 6
        path: LEGAL_URLS.imprint,
        component: ImpressumComponent,
        title: 'Impressum',
    },
    {
        // 7
        path: LEGAL_URLS.about,
        component: AboutComponent,
        title: 'Über uns',
    },
    {
        // 8
        path: LEGAL_URLS.privacy,
        component: PrivacyPolicyComponent,
        title: 'Datenschutzerklärung',
    },
    {
        // 9
        path: LEGAL_URLS.terms,
        component: AgbComponent,
        title: 'Nutzungsbedingungen',
    },
    {
        path: SIDEBAR_OPTION_URLS.settings,
        loadComponent: () => import("./features/settings/settings.component").then(m => m.SettingsComponent),
        canActivate: [authGuard],
        canDeactivate: [(component: SettingsComponent) => component.canLeave()],
        title: "Einstellungen",
    },
    {
        // 10
        path: SIDEBAR_OPTION_URLS.dataBackup,
        loadComponent: () =>
            import(
                '../features/backup/pages/backup-page/backup-page.component'
            ).then((c) => c.BackupPageComponent),
        canActivate: [authGuard],
        title: 'Meine Backups',
    },
    {
        // 11
        path: AUTHENTICATION_URLS.deleteAccount,
        component: AccountFormComponent,
        data: { mode: 'delete' },
        canActivate: [authGuard],
        title: 'Account löschen'
    },
    {
        path: 'admin',
        canActivate: [authGuard],
        loadChildren: () => import('./features/admin/admin.routes').then(m => m.ADMIN_ROUTES),
    },
    {
        // rest
        path: '**',
        redirectTo: '/',
        pathMatch: 'full',
    },
];
