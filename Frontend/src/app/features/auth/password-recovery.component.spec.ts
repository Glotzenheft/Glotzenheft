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

import { Location } from '@angular/common';
import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';
import { page } from 'vitest/browser';
import { provideAppTesting } from '../../../testing/app-test-providers';
import { routes } from '../../app.routes';
import { PasswordRecoveryComponent } from './password-recovery.component';

describe('Password recovery', () => {
    const token = 'c'.repeat(64);
    const api = '/api/password-reset/';
    let http: HttpTestingController;
    let harness: RouterTestingHarness;

    beforeEach(async () => {
        TestBed.configureTestingModule({ providers: [provideAppTesting(), provideRouter(routes)] });
        http = TestBed.inject(HttpTestingController);
        harness = await RouterTestingHarness.create();
    });

    afterEach(() => {
        vi.useRealTimers();
        http.verify();
    });

    it('requests a link without disclosing membership and blocks early resends', async () => {
        const form = await harness.navigateByUrl('/auth/forgot-password', PasswordRecoveryComponent);
        vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
        form.email = ' alice@example.test ';
        const submit = form.submit();
        const req = http.expectOne(api + 'request');
        expect(req.request.body).toEqual({ email: 'alice@example.test' });
        req.flush(null, { status: 202, statusText: 'Accepted' });
        await submit;
        harness.detectChanges();
        expect(harness.routeNativeElement?.textContent).toContain('Wenn die Adresse');
        expect(form.seconds()).toBe(60);
        await form.submit();
        http.expectNone(api + 'request');
        vi.advanceTimersByTime(60000);
        expect(form.seconds()).toBe(0);
    });

    it.each([320, 1440])('clears the URL and confirms only matching passwords at %i px', async width => {
        await page.viewport(width, 800);
        const form = await harness.navigateByUrl('/auth/recover#' + token, PasswordRecoveryComponent);
        expect(TestBed.inject(Location).path(true)).toBe('/auth/recover');
        const check = http.expectOne(api + 'check');
        expect(check.request.body).toEqual({ token });
        check.flush(null);
        await harness.fixture.whenStable();
        harness.detectChanges();
        const panel = harness.routeNativeElement!.querySelector<HTMLElement>('.account-panel')!;
        expect(panel.scrollWidth).toBeLessThanOrEqual(panel.clientWidth);
        expect(panel.textContent).not.toContain(token);
        form.password = 'Ein ausreichend langer Testsatz';
        form.repeat = 'anders';
        await form.submit();
        expect(form.error()).toContain('stimmen nicht');
        http.expectNone(api + 'confirm');
        form.repeat = form.password;
        const save = form.submit();
        const req = http.expectOne(api + 'confirm');
        expect(req.request.body).toEqual({ token, new_password: form.password });
        req.flush(null, { status: 204, statusText: 'OK' });
        await save;
        expect(form.step()).toBe('done');
        expect(form.password).toBe('');
        expect(form.repeat).toBe('');
        await form.submit();
        http.expectNone(api + 'confirm');
    });

    it('does not send malformed tokens to the API', async () => {
        const form = await harness.navigateByUrl('/auth/recover#invalid', PasswordRecoveryComponent);
        expect(form.step()).toBe('invalid');
        http.expectNone(api + 'check');
    });

    it('offers a fresh link if the link expires while entering the password', async () => {
        const form = await harness.navigateByUrl('/auth/recover#' + token, PasswordRecoveryComponent);
        http.expectOne(api + 'check').flush(null);
        await harness.fixture.whenStable();
        form.password = form.repeat = 'Ein ausreichend langer Testsatz';
        const save = form.submit();
        http.expectOne(api + 'confirm').flush(null, { status: 410, statusText: 'Gone' });
        await save;
        expect(form.step()).toBe('invalid');
        harness.detectChanges();
        expect(harness.routeNativeElement?.textContent).toContain('Neuen Link anfordern');
    });
});
