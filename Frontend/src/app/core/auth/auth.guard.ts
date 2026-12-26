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
import { storedToken } from './stored-token';

export const authGuard: CanActivateFn = (route) => {
    const router = inject(Router);
    const toast = inject(UC_TriggerToast);
    const account = inject(CurrentAccountService).account;
    const path = route.routeConfig?.path;
    const guestPage = path === AUTHENTICATION_URLS.logIn || path === AUTHENTICATION_URLS.register;
    const anonymous = () => {
        account.set(null);
        if (guestPage) return true;
        toast.execute();
        return router.parseUrl('/' + AUTHENTICATION_URLS.logIn);
    };

    const token = storedToken();
    if (!token) return anonymous();

    const messages = inject(MessageService);
    return inject(HttpClient).get<CurrentAccount>(ROUTE_CURRENT_ACCOUNT, { timeout: 8000, transferCache: false }).pipe(
        map(profile => {
            if (storedToken() !== token) return false;
            if (!profile?.username || !Array.isArray(profile.roles) || profile.status !== 'active') {
                throw new Error('Invalid account response');
            }
            account.set(profile);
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
