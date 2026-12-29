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

import { isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject, Injector, PLATFORM_ID } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, EMPTY, throwError } from 'rxjs';
import { API_ROUTE, ROUTE_CURRENT_ACCOUNT, ROUTE_LOGIN, ROUTE_REGISTER } from '../../shared/variables/api-routes';
import { SessionNoticeService } from '../auth/session-notice.service';
import { sessionHint } from '../auth/session-hint';
import { SiteService } from '../settings/site.service';
import { AUTHENTICATION_URLS } from '../constants/urls.constants';
import { IT_USER_REPOSITORY } from '../interfaces/user.repository';

function csrfToken(): string {
    const existing = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([a-f0-9]{64})(?:;|$)/);
    if (existing) return existing[1];
    const value = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
    document.cookie = 'XSRF-TOKEN=' + value + '; Path=/; SameSite=Strict' +
        (location.protocol === 'https:' ? '; Secure' : '');
    return value;
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return next(req);

    const url = URL.parse(req.url, document.baseURI);
    if (!url || url.origin !== location.origin || !url.pathname.startsWith(API_ROUTE)) return next(req);

    const headers: Record<string, string> = {};
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) headers['X-XSRF-TOKEN'] = csrfToken();
    if (navigator.userActivation?.isActive) headers['X-User-Activity'] = '1';
    const request = req.clone({ setHeaders: headers, transferCache: false });
    const hint = sessionHint();
    const checkSession = hint && ![ROUTE_LOGIN, ROUTE_LOGIN + '/mfa', ROUTE_LOGIN + '/passkey', ROUTE_LOGIN + '/passkey/options',
        ROUTE_REGISTER, ROUTE_REGISTER + '/confirm', '/api/logout'].includes(url.pathname);

    const injector = inject(Injector);
    return next(request).pipe(
        catchError((error: HttpErrorResponse) => {
            if (error.status === 403 && /^\/api\/(statistic|tags|tracklists|tracklist-episodes|tracklist-seasons|activities|user-activities|archive|movie|tv|media|search|multi-search)(\/|$)/.test(url.pathname)) {
                void injector.get(SiteService).refreshAccess();
            }
            if (error.status === 503 && error.error?.error === 'maintenance') injector.get(SiteService).maintenance();
            if (checkSession && error.status === 401) {
                if (sessionHint() !== hint) return EMPTY;
                injector.get(IT_USER_REPOSITORY).logoutOfAccount();
                injector.get(SessionNoticeService).ended();
                const router = injector.get(Router);
                if (router.navigated && url.pathname !== ROUTE_CURRENT_ACCOUNT) {
                    void router.navigateByUrl('/' + AUTHENTICATION_URLS.logIn, { replaceUrl: true });
                }
            }
            return throwError(() => error);
        }),
    );
};
