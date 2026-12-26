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

import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, Router, RouterStateSnapshot } from '@angular/router';
import { MessageService } from '@openng/optimus-ui/api';
import { firstValueFrom, isObservable } from 'rxjs';
import { vi } from 'vitest';
import { provideAppConfig } from '../../app.providers';
import { TMDB_SIDEBAR_URLS } from '../constants/urls.constants';
import { authInterceptor } from '../interceptors/auth.interceptor';
import { CurrentAccountService } from './current-account.service';
import { authGuard } from './auth.guard';

describe('API authentication', () => {
    let http: HttpTestingController;
    let client: HttpClient;
    let router: Router;

    const profile = { username: 'Ada', status: 'active', roles: ['ROLE_USER'] } as const;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                ...provideAppConfig(), MessageService, provideRouter([]),
                provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting(),
            ],
        });
        http = TestBed.inject(HttpTestingController);
        client = TestBed.inject(HttpClient);
        router = TestBed.inject(Router);
        localStorage.setItem('token', 'current');
    });

    afterEach(() => {
        localStorage.removeItem('token');
        http.verify();
    });

    function activate(path: string) {
        const result = TestBed.runInInjectionContext(() => authGuard(
            { routeConfig: { path } } as ActivatedRouteSnapshot, {} as RouterStateSnapshot,
        ));
        return isObservable(result) ? firstValueFrom(result) : Promise.resolve(result);
    }

    it('sends the token only to the API and excludes anonymous endpoints', () => {
        for (const url of [
            'https://example.org/api/media', '//example.org/api/media', '/api-other', '/api/../assets',
            '/api/login', '/api/register?x=1', '/assets/icon.svg',
        ]) {
            client.get(url).subscribe();
            const req = http.expectOne(url);
            expect(req.request.headers.has('Authorization')).toBe(false);
            req.flush({});
        }
    });

    it('checks a stored token before redirecting away from login', async () => {
        const result = activate('auth/login');
        const req = http.expectOne('/api/auth/me');
        expect(req.request.headers.get('Authorization')).toBe('Bearer current');
        req.flush(profile);
        expect(TestBed.inject(CurrentAccountService).account()).toEqual(profile);
        expect(String(await result)).toBe('/' + TMDB_SIDEBAR_URLS.dashboard);
    });

    it('ignores a late profile after changing accounts', async () => {
        const result = activate('settings');
        localStorage.setItem('token', 'new');
        http.expectOne('/api/auth/me').flush(profile);
        expect(await result).toBe(false);
        expect(TestBed.inject(CurrentAccountService).account()).toBeNull();
    });

    it('denies access without a token and allows the login page', async () => {
        localStorage.removeItem('token');
        expect(String(await activate('settings'))).toBe('/auth/login');
        expect(await activate('auth/login')).toBe(true);
    });

    it('clears invalid credentials and redirects to login', async () => {
        const result = activate('settings');
        http.expectOne('/api/auth/me').flush({}, { status: 401, statusText: 'Unauthorized' });
        expect(String(await result)).toBe('/auth/login');
        expect(localStorage.getItem('token')).toBeNull();
    });

    it.each([0, 403, 503])('retains the session on status %i and blocks the protected page', async status => {
        const result = activate('settings');
        const req = http.expectOne('/api/auth/me');
        if (status === 0) req.error(new ProgressEvent('error'));
        else req.flush({}, { status, statusText: 'Error' });
        expect(String(await result)).toBe('/');
        expect(localStorage.getItem('token')).toBe('current');
    });

    it('redirects only once for parallel unauthorized API requests', () => {
        const account = TestBed.inject(CurrentAccountService).account;
        account.set(profile);
        router.navigated = true;
        const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
        for (let i = 0; i < 2; i++) client.get('/api/media').subscribe({ error: () => {} });
        const requests = http.match('/api/media');
        expect(requests).toHaveLength(2);
        for (const req of requests) req.flush({}, { status: 401, statusText: 'Unauthorized' });
        expect(navigate).toHaveBeenCalledTimes(1);
        expect(account()).toBeNull();
        expect(localStorage.getItem('token')).toBeNull();
    });

    it('ignores a late 401 after another account signed in', () => {
        client.get('/api/media').subscribe();
        localStorage.setItem('token', 'new');
        http.expectOne('/api/media').flush({}, { status: 401, statusText: 'Unauthorized' });
        expect(localStorage.getItem('token')).toBe('new');
    });
});
