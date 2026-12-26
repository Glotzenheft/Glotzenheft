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
import { IT_USER_REPOSITORY } from '../interfaces/user.repository';
import { authInterceptor } from '../interceptors/auth.interceptor';
import { CurrentAccountService } from './current-account.service';
import { SessionNoticeService } from './session-notice.service';
import { authGuard } from './auth.guard';
import { SiteService } from '../settings/site.service';

describe('API authentication', () => {
    let http: HttpTestingController;
    let client: HttpClient;
    let router: Router;

    const profile = { id: 17, username: 'Ada', status: 'active', roles: ['ROLE_USER'] } as const;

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
        localStorage.setItem('glotzenheft.account', '17.current');
    });

    afterEach(() => {
        localStorage.removeItem('glotzenheft.account');
        http.verify();
    });

    function activate(path: string) {
        const result = TestBed.runInInjectionContext(() => authGuard(
            { routeConfig: { path } } as ActivatedRouteSnapshot, {} as RouterStateSnapshot,
        ));
        return isObservable(result) ? firstValueFrom(result) : Promise.resolve(result);
    }

    it('switches to maintenance on an API response and preserves the login entry for administrators', async () => {
        localStorage.removeItem('glotzenheft.account');
        const site = TestBed.inject(SiteService);
        client.get('/api/media').subscribe({error:()=>{}});
        http.expectOne('/api/media').flush({error:'maintenance'},{status:503,statusText:'Unavailable'});
        expect(site.info().maintenance).toBe(true);
        const guest = activate('admin');
        http.expectOne('/api/auth/me').flush({}, {status:401,statusText:'Unauthorized'});
        expect(String(await guest)).toBe('/auth/login?admin=1');
        const member = activate('admin');
        http.expectOne('/api/auth/me').flush(profile);
        expect(String(await member)).toBe('/');
        http.expectNone('/api/user/settings/sfw');
        const admin = activate('admin');
        http.expectOne('/api/auth/me').flush({...profile,roles:['ROLE_USER','ROLE_ADMIN']});
        expect(await admin).toBe(true);
    });

    it('protects mutations including login and logout with a matching CSRF cookie and header', () => {
        for (const url of ['/api/register', '/api/login', '/api/logout', '/api/user']) {
            client.post(url, {}).subscribe();
            const req = http.expectOne(url);
            const csrf = req.request.headers.get('X-XSRF-TOKEN');
            expect(csrf).toMatch(/^[a-f0-9]{64}$/);
            expect(document.cookie).toContain('XSRF-TOKEN=' + csrf);
            req.flush({});
        }
    });

    it('keeps the active account when the server cannot confirm logout', async () => {
        const users = TestBed.inject(IT_USER_REPOSITORY);
        const attempt = users.endSession();
        http.expectOne({ method: 'POST', url: '/api/logout' }).flush({}, { status: 503, statusText: 'Unavailable' });
        expect(await attempt).toBe(false);
        expect(localStorage.getItem('glotzenheft.account')).toBe('17.current');
        const retry = users.endSession();
        http.expectOne('/api/logout').flush(null, { status: 204, statusText: 'No Content' });
        expect(await retry).toBe(true);
        expect(localStorage.getItem('glotzenheft.account')).toBeNull();
    });

    it('never sends a bearer token', () => {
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

    it('checks the session before redirecting away from login', async () => {
        const result = activate('auth/login');
        const req = http.expectOne('/api/auth/me');
        expect(req.request.headers.has('Authorization')).toBe(false);
        req.flush(profile);
        expect(TestBed.inject(CurrentAccountService).account()).toEqual(profile);
        expect(String(await result)).toBe('/' + TMDB_SIDEBAR_URLS.dashboard);
    });

    it('ignores a late profile after changing accounts', async () => {
        const result = activate('settings');
        localStorage.setItem('glotzenheft.account', 'new');
        http.expectOne('/api/auth/me').flush(profile);
        expect(await result).toBe(false);
        expect(TestBed.inject(CurrentAccountService).account()).toBeNull();
    });

    it('denies access without a session and allows the login page', async () => {
        localStorage.removeItem('glotzenheft.account');
        for (const path of ['settings', 'auth/login']) {
            const result = activate(path);
            http.expectOne('/api/auth/me').flush({}, { status: 401, statusText: 'Unauthorized' });
            expect(String(await result)).toBe(path === 'settings' ? '/auth/login' : 'true');
        }
    });

    it('clears invalid credentials and redirects to login', async () => {
        const result = activate('settings');
        http.expectOne('/api/auth/me').flush({}, { status: 401, statusText: 'Unauthorized' });
        expect(String(await result)).toBe('/auth/login');
        expect(localStorage.getItem('glotzenheft.account')).toBeNull();
    });

    it.each([0, 403, 503])('retains the session on status %i and blocks the protected page', async status => {
        const result = activate('settings');
        const req = http.expectOne('/api/auth/me');
        if (status === 0) req.error(new ProgressEvent('error'));
        else req.flush({}, { status, statusText: 'Error' });
        expect(String(await result)).toBe('/');
        expect(localStorage.getItem('glotzenheft.account')).toBe('17.current');
    });

    it('redirects only once for parallel unauthorized API requests', () => {
        const account = TestBed.inject(CurrentAccountService).account;
        account.set(profile);
        const notify = vi.spyOn(TestBed.inject(MessageService), 'add');
        TestBed.inject(SessionNoticeService).mounted();
        router.navigated = true;
        const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
        for (let i = 0; i < 2; i++) client.get('/api/media').subscribe({ error: () => {} });
        const requests = http.match('/api/media');
        expect(requests).toHaveLength(2);
        for (const req of requests) req.flush({}, { status: 401, statusText: 'Unauthorized' });
        expect(notify).toHaveBeenCalledTimes(1);
        expect(notify).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Sitzung beendet' }));
        expect(navigate).toHaveBeenCalledTimes(1);
        expect(account()).toBeNull();
        expect(localStorage.getItem('glotzenheft.account')).toBeNull();
    });

    it('ignores a late 401 after another account signed in', () => {
        client.get('/api/media').subscribe();
        localStorage.setItem('glotzenheft.account', 'new');
        http.expectOne('/api/media').flush({}, { status: 401, statusText: 'Unauthorized' });
        expect(localStorage.getItem('glotzenheft.account')).toBe('new');
    });
});
