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

import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { vi } from 'vitest';
import { provideAppTesting } from '../../../testing/app-test-providers';
import { AccountFormComponent } from './account-form.component';

describe('Account forms', () => {
    let http: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({ providers: provideAppTesting() });
        http = TestBed.inject(HttpTestingController);
        vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    });

    afterEach(() => {
        http.verify();
        localStorage.removeItem('glotzenheft.account');
    });

    function create(mode: string) {
        const fixture = TestBed.createComponent(AccountFormComponent);
        fixture.componentRef.setInput('mode', mode);
        fixture.detectChanges();
        return fixture.componentInstance;
    }

    it('requires matching passwords and consent, then sends no security question', async () => {
        const form = create('register');
        form.username = 'Marie 42';
        await form.submit();
        expect(form.error()).toContain('Unterstriche');
        form.username = 'Marie_42';
        form.password = 'Das ist ein langer Testsatz.';
        await form.submit();
        expect(form.error()).toContain('stimmen nicht');
        form.repeat = form.password;
        await form.submit();
        expect(form.error()).toContain('Nutzungsbedingungen');
        form.accepted = true;
        const submitted = form.submit();
        const req = http.expectOne('/api/register');
        expect(req.request.body).toEqual({ username: form.username, password: form.password, terms_accepted: true });
        req.flush({ message: 'registered' });
        await submitted;
        expect(localStorage.getItem('glotzenheft.account')).toBeNull();
    });

    it('allows existing passwords and displays the server retry delay', async () => {
        const form = create('login');
        form.username = 'Marie';
        form.current = 'short';
        const submitted = form.submit();
        http.expectOne('/api/login').flush({}, {
            status: 429, statusText: 'Too many requests', headers: { 'Retry-After': '37' },
        });
        await submitted;
        expect(form.error()).toContain('37 Sekunden');
        expect(form.busy()).toBe(false);
    });

    it('only logs out after a confirmed password change', async () => {
        localStorage.setItem('glotzenheft.account', 'test');
        const form = create('change');
        form.current = 'wrong';
        form.password = form.repeat = 'Ein neues Testpasswort';
        const attempt = form.submit();
        http.expectOne('/api/user').flush({}, { status: 403, statusText: 'Forbidden' });
        await attempt;
        expect(form.error()).toContain('aktuelle Passwort');
        expect(localStorage.getItem('glotzenheft.account')).toBe('test');
        form.current = 'correct';
        const submitted = form.submit();
        const req = http.expectOne('/api/user');
        expect(req.request.body).toEqual({ current_password: 'correct', new_password: form.password });
        req.flush('changed');
        await submitted;
        expect(localStorage.getItem('glotzenheft.account')).toBeNull();
    });

    it('requires explicit deletion confirmation and the current password', async () => {
        localStorage.setItem('glotzenheft.account', 'test');
        const form = create('delete');
        form.current = 'correct';
        await form.submit();
        expect(form.error()).toContain('Löschung');
        form.accepted = true;
        const submitted = form.submit();
        const req = http.expectOne({ method: 'DELETE', url: '/api/user' });
        expect(req.request.body).toEqual({ current_password: 'correct' });
        req.flush('deleted');
        await submitted;
        expect(localStorage.getItem('glotzenheft.account')).toBeNull();
    });
});
