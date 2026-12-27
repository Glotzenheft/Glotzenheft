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
import { page } from 'vitest/browser';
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
        vi.restoreAllMocks();
        vi.useRealTimers();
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
        if (mode === 'login') {
            expect(fixture.nativeElement.querySelector('a[href="/auth/forgot-password"]')?.textContent).toContain('Passwort vergessen?');
        }
    });

    it('uses a discoverable passkey without password and waits for MFA', async () => {
        const form = create('login');
        const get = vi.spyOn(navigator.credentials, 'get').mockResolvedValue({
            type: 'public-key', id: 'example', toJSON: () => ({ type: 'public-key', id: 'example' }),
        } as unknown as Credential);
        const login = form.submit(false, true);
        http.expectOne('/api/login/passkey/options').flush({ token: 'a', options: { challenge: 'YWJj', userVerification: 'required' } });
        await vi.waitFor(() => expect(get).toHaveBeenCalled());
        expect(get.mock.calls[0][0]?.publicKey?.challenge).toBeInstanceOf(ArrayBuffer);
        const req = http.expectOne('/api/login/passkey');
        expect(req.request.body).toEqual({ token: 'a', remember: false, credential: '{"type":"public-key","id":"example"}' });
        req.flush({ challenge: 'second' }, { status: 202, statusText: 'Accepted' });
        await login;
        expect(form.loginChallenge()).toBe('second');
        expect(TestBed.inject(Router).navigateByUrl).not.toHaveBeenCalled();
        form.resetFactor(true);
        get.mockRejectedValue(new DOMException('Cancelled', 'NotAllowedError'));
        const cancelled = form.submit(false, true);
        http.expectOne('/api/login/passkey/options').flush({ token: 'b', options: { challenge: 'YWJj' } });
        await cancelled;
        expect(form.error()).toContain('abgebrochen');
        expect(form.busy()).toBe(false);
    });

    it('creates an account immediately without an email address', async () => {
        const form = create('register');
        form.username = 'Marie_42';
        form.password = form.repeat = 'Das ist ein langer Testsatz.';
        form.accepted = true;
        form.email = '  ';
        const submitted = form.submit();
        const req = http.expectOne('/api/register');
        expect(req.request.body).not.toHaveProperty('email');
        req.flush({ created: true }, { status: 201, statusText: 'Created' });
        await submitted;
        expect(form.challenge()).toBe('');
        expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/auth/login', { replaceUrl: true });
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
        form.email = 'falsch';
        await form.submit();
        expect(form.error()).toContain('E-Mail-Adresse');
        form.email = 'marie@example.test';
        vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
        const submitted = form.submit();
        const req = http.expectOne('/api/register');
        expect(req.request.body).toEqual({ username: form.username, email: form.email, password: form.password, terms_accepted: true });
        req.flush({ challenge: 'test-id' }, { status: 202, statusText: 'Accepted' });
        await submitted;
        expect(form.password).toBe('');
        expect(form.repeat).toBe('');
        expect(TestBed.inject(Router).navigateByUrl).not.toHaveBeenCalled();
        expect(form.resendSeconds()).toBe(60);
        vi.advanceTimersByTime(59000);
        expect(form.resendSeconds()).toBe(1);
        await form.confirmRegistration(true);
        http.expectNone('/api/register/confirm');
        vi.advanceTimersByTime(1000);
        expect(form.resendSeconds()).toBe(0);
        const resend = form.confirmRegistration(true);
        const retry = http.expectOne('/api/register/confirm');
        expect(retry.request.body).toEqual({ challenge: 'test-id', resend: true });
        retry.flush({ status: 202 });
        await resend;
        expect(form.resendSeconds()).toBe(60);
        form.code = '012345';
        const verification = form.submit();
        const confirm = http.expectOne('/api/register/confirm');
        expect(confirm.request.body).toEqual({ challenge: 'test-id', code: '012345' });
        confirm.flush({ status: 201 }, { status: 201, statusText: 'Created' });
        await verification;
        expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/auth/login', { replaceUrl: true });
        expect(localStorage.getItem('glotzenheft.account')).toBeNull();
    });

    it.each([320, 1280])('keeps the registration code form usable at %i pixels and handles expiry', async width => {
        await page.viewport(width, 800);
        const fixture = TestBed.createComponent(AccountFormComponent);
        fixture.componentRef.setInput('mode', 'register');
        const form = fixture.componentInstance;
        form.email = 'long'.repeat(15) + '@example.test';
        form.challenge.set('test-id');
        fixture.detectChanges();
        await fixture.whenStable();
        const host: HTMLElement = fixture.nativeElement.querySelector('.account-panel');
        expect(host.scrollWidth).toBeLessThanOrEqual(host.clientWidth);
        const input = host.querySelector<HTMLInputElement>('#signup-code')!.getBoundingClientRect();
        const resend = host.querySelector<HTMLButtonElement>('button[aria-label="Neuen Code anfordern"]')!;
        const button = resend.getBoundingClientRect();
        expect(button.left).toBeGreaterThan(input.right);
        expect(button.top).toBeCloseTo(input.top, 0);
        expect(button.height).toBeCloseTo(input.height, 0);
        expect(button.width).toBeGreaterThanOrEqual(44);
        resend.click();
        fixture.detectChanges();
        expect(resend.disabled).toBe(true);
        const request = http.expectOne('/api/register/confirm');
        expect(request.request.body).toEqual({ challenge: 'test-id', resend: true });
        request.flush({ status: 202 }, { status: 202, statusText: 'Accepted' });
        await fixture.whenStable();
        fixture.detectChanges();
        expect(host.textContent).toContain('Neuer Code angefordert');
        expect(resend.disabled).toBe(true);
        expect(host.textContent).toContain('Neuer Code in');
        expect(host.querySelector('input[type=password]')).toBeNull();
        for (const status of [422, 410]) {
            form.code = '111111';
            const attempt = form.confirmRegistration();
            http.expectOne('/api/register/confirm').flush({}, { status, statusText: 'Error' });
            await attempt;
            expect(form.code).toBe('');
            expect(form.challenge()).toBe(status === 422 ? 'test-id' : '');
        }
        fixture.detectChanges();
        expect(host.querySelector('#signup-email')).not.toBeNull();
        expect(host.textContent).toContain('nicht mehr gültig');
    });

    it('distinguishes deactivation from a wrong password without disclosing the internal reason', async () => {
        const form = create('login');
        form.username = 'Marie';
        form.current = 'test';
        const submitted = form.submit();
        http.expectOne('/api/login').flush({error:'account_deactivated',reason:'Nur intern'},
            {status:403,statusText:'Forbidden'});
        await submitted;
        expect(form.error()).toContain('Dein Konto ist deaktiviert');
        expect(form.error()).not.toContain('Nur intern');
        expect(form.error()).not.toContain('falsch');
        expect(localStorage.getItem('glotzenheft.account')).toBeNull();
    });

    it.each([10, 0])('shows the public suspension notice after valid credentials (%i days)', async days => {
        const form = create('login');
        form.username = 'Marie';
        form.current = 'test';
        const submitted = form.submit();
        http.expectOne('/api/login').flush({
            error:'account_suspended', until:days ? Math.floor(Date.now()/1000)+days*86400 : null,
            message:'Bitte melde dich beim Team.', reason:'Nur intern',
        }, {status:403,statusText:'Forbidden'});
        await submitted;
        expect(form.error()).toContain(days ? '10 Tage' : 'unbefristet');
        expect(form.error()).toContain('Bitte melde dich beim Team.');
        expect(form.error()).not.toContain('Nur intern');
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

    it('keeps the account anonymous until the second step and never resends the password', async () => {
        const form = create('login');
        form.username = 'Marie';
        form.current = 'test-password';
        const start = form.submit();
        http.expectOne('/api/login').flush({ challenge: 'proof' }, { status: 202, statusText: 'Accepted' });
        await start;
        expect(form.current).toBe('');
        expect(localStorage.getItem('glotzenheft.account')).toBeNull();
        expect(TestBed.inject(Router).navigateByUrl).not.toHaveBeenCalled();
        form.code = '001234';
        const attempt = form.submit();
        const proof = http.expectOne('/api/login/mfa');
        expect(proof.request.body).toEqual({ challenge: 'proof', code: '001234' });
        proof.flush({}, { status: 401, statusText: 'Unauthorized' });
        await attempt;
        expect(form.code).toBe('');
        expect(form.error()).toContain('Code ungültig');
        form.resetFactor();
        form.code = 'ABCDE-01234-ABCDE-56789';
        const finish = form.submit();
        const backup = http.expectOne('/api/login/mfa');
        expect(backup.request.body).toEqual({ challenge: 'proof', code: form.code });
        backup.flush({ id: 17, username: 'Marie', message: 'OK' });
        await vi.waitFor(() => expect(localStorage.getItem('glotzenheft.account')).toMatch(/^17\./));
        await Promise.resolve();
        http.expectOne('/api/user/settings/sfw').flush({ sfwMode: false });
        await finish;
        expect(form.loginChallenge()).toBe('');
        expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalled();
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
