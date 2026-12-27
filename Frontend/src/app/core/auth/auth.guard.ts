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
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { MessageService } from '@openng/optimus-ui/api';
import { catchError, map, of } from 'rxjs';
import { ROUTE_CURRENT_ACCOUNT } from '../../shared/variables/api-routes';
import { AUTHENTICATION_URLS, TMDB_SIDEBAR_URLS } from '../constants/urls.constants';
import { UC_TriggerToast } from '../use-cases/auth/trigger-toast.use-case';
import { CurrentAccount, CurrentAccountService } from './current-account.service';
import { SfwService } from '../settings/sfw.service';
import { IT_USER_REPOSITORY } from '../interfaces/user.repository';
import { SessionNoticeService } from './session-notice.service';
import { sessionHint } from './session-hint';
import { SiteService } from '../settings/site.service';

export const authGuard: CanActivateFn = (route) => {
    const router = inject(Router);
    const notice = inject(SessionNoticeService);
    const toast = inject(UC_TriggerToast);
    const account = inject(CurrentAccountService).account;
    const path = route.routeConfig?.path;
    const maintenance = inject(SiteService).info().maintenance;
    const guestPage = path === AUTHENTICATION_URLS.logIn || path === AUTHENTICATION_URLS.register;
    const anonymous = () => {
        account.set(null);
        if (guestPage) return true;
        if (path === 'admin') return router.parseUrl('/' + AUTHENTICATION_URLS.logIn + '?admin=1');
        if (maintenance) return router.parseUrl('/');
        if (!notice.recentlyEnded) toast.execute();
        return router.parseUrl('/' + AUTHENTICATION_URLS.logIn);
    };

    if (typeof localStorage === 'undefined') return anonymous();
    const hint = sessionHint();
    const users = inject(IT_USER_REPOSITORY);
    const sfw = inject(SfwService);

    const messages = inject(MessageService);
    return inject(HttpClient).get<CurrentAccount>(ROUTE_CURRENT_ACCOUNT, { timeout: 8000, transferCache: false }).pipe(
        map(profile => {
            if (sessionHint() !== hint) return false;
            if (!Number.isSafeInteger(profile?.id) || profile.id < 1 || !profile.username || !Array.isArray(profile.roles) || profile.status !== 'active') {
                throw new Error('Invalid account response');
            }
            const restored = Number(hint?.split('.')[0]) !== profile.id;
            const admin = profile.roles.includes('ROLE_ADMIN');
            const firstMaintenanceAccess = maintenance && admin && account()?.id !== profile.id;
            if (restored) users.rememberAccount(profile.id, profile.username);
            account.set(profile);
            if (maintenance && !admin) return router.parseUrl('/');
            if (restored || firstMaintenanceAccess) void sfw.load();
            if (guestPage && route.queryParamMap?.get('admin') === '1' && admin) {
                return router.parseUrl('/admin');
            }
            return guestPage ? router.parseUrl('/' + TMDB_SIDEBAR_URLS.dashboard) : true;
        }),
        catchError((error: HttpErrorResponse) => {
            if (error.status === 401) return of(anonymous());
            messages.add({
                severity: 'error',
                summary: error.status === 403 ? 'Kein Zugriff' : 'Anmeldung konnte nicht geprüft werden',
                detail: error.status === 403
                    ? 'Dir fehlt die Berechtigung für diese Seite.'
                    : 'Bitte prüfe deine Verbindung und versuche es erneut.',
            });
            return of(router.parseUrl('/'));
        }),
    );
};
