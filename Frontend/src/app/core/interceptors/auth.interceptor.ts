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
import { storedToken } from '../auth/stored-token';
import { AUTHENTICATION_URLS } from '../constants/urls.constants';
import { IT_USER_REPOSITORY } from '../interfaces/user.repository';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return next(req);

    const url = URL.parse(req.url, document.baseURI);
    const api = new URL(API_ROUTE, document.baseURI);
    if (!url || url.origin !== api.origin || !url.pathname.startsWith(api.pathname)
        || url.pathname === new URL(ROUTE_LOGIN, document.baseURI).pathname
        || url.pathname === new URL(ROUTE_REGISTER, document.baseURI).pathname) {
        return next(req);
    }

    const token = storedToken();
    if (!token) return next(req);
    const authorization = 'Bearer ' + token;
    if (req.headers.has('Authorization') && req.headers.get('Authorization') !== authorization) return next(req);

    const injector = inject(Injector);
    const authenticated = req.clone({ setHeaders: { Authorization: authorization } });
    return next(authenticated).pipe(
        catchError((error: HttpErrorResponse) => {
            if (error.status === 401) {
                // A late response from a previous login must not log out the new account.
                if (storedToken() !== token) return EMPTY;
                injector.get(IT_USER_REPOSITORY).logoutOfAccount();
                const router = injector.get(Router);
                // The guard handles its own redirect, including initial navigation.
                if (router.navigated && url.pathname !== new URL(ROUTE_CURRENT_ACCOUNT, document.baseURI).pathname) {
                    void router.navigateByUrl('/' + AUTHENTICATION_URLS.logIn, { replaceUrl: true });
                }
            }
            return throwError(() => error);
        }),
    );
};
