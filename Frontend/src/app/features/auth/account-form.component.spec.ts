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

    it.each([['login', '/auth/register'], ['register', '/auth/login']])('links from %s without encoding the path separator', (mode, path) => {
        const fixture = TestBed.createComponent(AccountFormComponent);
        fixture.componentRef.setInput('mode', mode);
        fixture.detectChanges();
        const link: HTMLAnchorElement = fixture.nativeElement.querySelector('a:not([target])');
        expect(link.pathname).toBe(path);
    });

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

    it.each([false, true])('only requests a persistent login when selected (%s)', async remember => {
        const form = create('login');
        expect(form.remember).toBe(false);
        form.username = 'Marie';
        form.current = 'test';
        form.remember = remember;
        const submitted = form.submit();
        const req = http.expectOne('/api/login');
        expect(req.request.body.remember).toBe(remember);
        req.flush({}, { status: 401, statusText: 'Unauthorized' });
        await submitted;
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

    it('keeps new passwords when cancelling and sends no request', async () => {
        const form = create('change');
        form.password = form.repeat = 'Ein neues Testpasswort';
        await form.submit();
        expect(form.confirming()).toBe(true);
        form.current = 'temporary';
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(form.confirming()).toBe(false);
        expect(form.current).toBe('');
        expect(form.password).toBe('Ein neues Testpasswort');
    });

    it('only changes the password after a successful confirmation', async () => {
        localStorage.setItem('glotzenheft.account', '17.test');
        const form = create('change');
        form.password = form.repeat = 'Ein neues Testpasswort';
        await form.submit();
        form.current = 'wrong';
        const attempt = form.submit(true);
        http.expectOne('/api/auth/confirm').flush({}, { status: 403, statusText: 'Forbidden' });
        await attempt;
        expect(form.error()).toContain('aktuelle Passwort');
        expect(form.current).toBe('');
        expect(form.confirming()).toBe(true);
        expect(localStorage.getItem('glotzenheft.account')).toBe('17.test');
        form.current = 'correct';
        const submitted = form.submit(true);
        const proof = http.expectOne('/api/auth/confirm');
        expect(proof.request.body).toEqual({ action: 'change_password', current_password: 'correct' });
        proof.flush(null);
        await Promise.resolve();
        const req = http.expectOne('/api/user');
        expect(req.request.body).toEqual({ new_password: form.password });
        req.flush('changed');
        await submitted;
        expect(localStorage.getItem('glotzenheft.account')).toBeNull();
    });

    it('requires explicit deletion confirmation and the current password', async () => {
        localStorage.setItem('glotzenheft.account', '17.test');
        const form = create('delete');
        await form.submit();
        expect(form.error()).toContain('Löschung');
        form.accepted = true;
        await form.submit();
        await form.submit(true);
        expect(form.error()).toContain('Passwort');
        form.current = 'correct';
        const submitted = form.submit(true);
        const proof = http.expectOne('/api/auth/confirm');
        expect(proof.request.body).toEqual({ action: 'delete_account', current_password: 'correct' });
        proof.flush(null);
        await Promise.resolve();
        const req = http.expectOne({ method: 'DELETE', url: '/api/user' });
        expect(req.request.body).toEqual({ confirm_deletion: true });
        req.flush('deleted');
        await submitted;
        expect(localStorage.getItem('glotzenheft.account')).toBeNull();
    });

    it('does not continue a pending deletion after switching accounts', async () => {
        localStorage.setItem('glotzenheft.account', '17.test');
        const form = create('delete');
        form.accepted = true;
        await form.submit();
        form.current = 'correct';
        const submitted = form.submit(true);
        localStorage.setItem('glotzenheft.account', '18.test');
        http.expectOne('/api/auth/confirm').flush(null);
        await submitted;
        http.expectNone('/api/user');
    });
});
