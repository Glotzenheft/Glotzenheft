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

import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SfwService } from '../../core/settings/sfw.service';
import { TestBed } from '@angular/core/testing';
import { page } from 'vitest/browser';
import { provideOptimus } from '@openng/optimus-ui/config';
import { MessageService } from '@openng/optimus-ui/api';
import { IT_USER_REPOSITORY } from '../../core/interfaces/user.repository';
import { glassPreset } from '../../core/layout/glass-preset';
import { vi } from 'vitest';
import { APPEARANCE_KEY, clearAccountData, CONTENT_SETTINGS_PREFIX } from '../../core/constants/device-preferences';
import { SettingsService } from '../../core/settings/settings.service';
import { BACKGROUND_ACCESS } from '../../core/settings/backgrounds';
import { ThemeService } from '../../core/settings/theme.service';
import { CurrentAccountService } from '../../core/auth/current-account.service';
import { SettingsComponent } from './settings.component';

describe('Appearance preferences', () => {
    const root = document.documentElement;
    const saved = localStorage.getItem(APPEARANCE_KEY);

    afterEach(() => {
        root.classList.remove('app-dark', 'colored-background', 'radial-background');
        root.style.removeProperty('--background-seed');
        root.style.removeProperty('--transparency');
        root.style.removeProperty('--gradient-direction');
        root.style.removeProperty('--custom-stops');
        root.style.removeProperty('--light-brightness');
        root.style.removeProperty('--dark-brightness');
        root.classList.remove('glass-reduced');
        document.body.classList.remove("content");
        if (saved === null) localStorage.removeItem(APPEARANCE_KEY);
        else localStorage.setItem(APPEARANCE_KEY, saved);
    });

    it.each([
        ['reduced', 100, 0],
        ['tinted', 100, 50],
        ['clear', 0, 50],
        ['clear', 70, 85],
        ['clear', 100, 100],
    ] as const)('maps legacy %s at %i to %i without converting twice', (glass, transparency, expected) => {
        localStorage.setItem(APPEARANCE_KEY, JSON.stringify({ theme: 'dark', glass, transparency }));
        const settings = new SettingsService();
        expect(settings.appearance()).toMatchObject({ theme: 'dark', transparency: expected });
        settings.updateAppearance({ theme: 'light' });
        expect(new SettingsService().appearance()).toMatchObject({ theme: 'light', transparency: expected });
    });

    it('rejects invalid stored colors and falls back when a background is unavailable', () => {
        localStorage.setItem(APPEARANCE_KEY, JSON.stringify({ background: 'invalid', customColor: 'url(x)' }));
        const previous = new SettingsService();
        expect(previous.activeBackground().id).toBe('petrol');
        expect(previous.appearance().customColor).toBe('#26948d');
        previous.updateAppearance({ background: 'custom', customColor: '#113355' });
        TestBed.configureTestingModule({ providers: [
            { provide: BACKGROUND_ACCESS, useValue: (id: string) => id !== 'custom' },
        ] });
        const settings = TestBed.inject(SettingsService);
        expect(settings.backgrounds().some(option => option.id === 'custom')).toBe(false);
        expect(settings.activeBackground().id).toBe('petrol');
        expect(settings.backgroundColor()).toBeNull();
        settings.updateAppearance({ background: 'ocean' });
        settings.updateAppearance({ background: 'custom' });
        expect(settings.activeBackground().id).toBe('ocean');
    });

    it.each([320, 1440])('previews, saves and resets the background at %i px', async width => {
        await page.viewport(width, 800);
        localStorage.removeItem(APPEARANCE_KEY);
        TestBed.inject(ThemeService);
        const fixture = TestBed.createComponent(SettingsComponent);
        const host: HTMLElement = fixture.nativeElement;
        const settings = fixture.componentInstance.settings;
        settings.updateAppearance({ theme: 'dark', transparency: 100 });
        fixture.detectChanges();
        const gradient = () => getComputedStyle(root).getPropertyValue('--page-gradient');
        const original = gradient();
        expect(original).toContain('38, 148, 141');
        const select = (id: string) => {
            host.querySelector<HTMLInputElement>('input[value="' + id + '"]')!.click();
            fixture.detectChanges();
        };
        select('ocean');
        expect(gradient()).not.toBe(original);
        const picker = host.querySelector<HTMLInputElement>('input[type=color]')!;
        picker.value = '#ee7711';
        picker.dispatchEvent(new Event('change'));
        fixture.detectChanges();
        const dark = gradient();
        expect(dark).toContain('#ee7711');
        expect(new SettingsService().backgroundColor()).toBe('#ee7711');
        settings.updateAppearance({ theme: 'light' });
        fixture.detectChanges();
        expect(gradient()).not.toBe(dark);
        expect(gradient()).toContain('#ee7711');
        expect(host.scrollWidth).toBeLessThanOrEqual(host.clientWidth);
        settings.updateAppearance({ theme: 'dark' });
        select('petrol');
        expect(gradient()).toBe(original);
        expect(settings.appearance().transparency).toBe(100);
        select('custom');
        expect(gradient()).toBe(dark);
        for (let i = 0; i < 4; i++) {
            host.querySelector<HTMLButtonElement>('.stops p-button button')!.click();
            fixture.detectChanges();
        }
        expect(host.querySelectorAll('input[type=color]')).toHaveLength(5);
        expect(host.querySelector('.stops p-button')).toBeNull();
        expect(host.scrollWidth).toBeLessThanOrEqual(host.clientWidth);
        const preview = () => getComputedStyle(host.querySelector('.result')!).backgroundImage;
        const normal = preview();
        expect(normal).not.toBe('none');
        for (const color of settings.appearance().extraColors) expect(gradient()).toContain(color);
        settings.updateAppearance({ lightBrightness: 0 });
        fixture.detectChanges();
        expect(preview()).toBe(normal);
        settings.updateAppearance({ darkBrightness: 100 });
        fixture.detectChanges();
        expect(preview()).not.toBe(normal);
        settings.updateAppearance({ theme: 'light', direction: 'to bottom right' });
        fixture.detectChanges();
        const strong = preview();
        expect(strong).toContain('to right bottom');
        const swatch = host.querySelector<HTMLElement>('.result')!;
        swatch.style.color = 'color-mix(in srgb, #ee7711 52%, white)';
        expect(strong).toContain(getComputedStyle(swatch).color);
        expect(new SettingsService().appearance().direction).toBe('to bottom right');
        host.querySelector<HTMLButtonElement>('.stop button')!.click();
        fixture.detectChanges();
        const restored = new SettingsService().appearance();
        expect(restored.extraColors).toHaveLength(3);
        settings.updateAppearance({ direction: 'radial' });
        fixture.detectChanges();
        expect(preview()).toContain('radial-gradient');
        expect(new SettingsService().appearance().direction).toBe('radial');
        for (const color of restored.extraColors) expect(gradient()).toContain(color);
        select('petrol');
        expect(preview()).toContain('radial-gradient');
        expect(gradient()).not.toContain(restored.customColor);
        settings.updateAppearance({ direction: 'to right' });
        fixture.detectChanges();
        expect(preview()).not.toContain('radial-gradient');
        expect(preview()).toContain('to right');
        expect(restored).toMatchObject({ lightBrightness: 0, darkBrightness: 100 });
    });

    it.each([320, 1440])('applies and persists choices at %i px', async width => {
        await page.viewport(width, 800);
        localStorage.setItem(APPEARANCE_KEY, 'invalid');
        TestBed.inject(ThemeService);
        const fixture = TestBed.createComponent(SettingsComponent);
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
        expect(new SettingsService().appearance()).toMatchObject({ theme: 'system', transparency: 85 });
        const host: HTMLElement = fixture.nativeElement;
        host.parentElement!.classList.add('content');
        const slider = host.querySelector<HTMLElement>('[role="slider"]')!;
        expect(slider.getAttribute('aria-valuenow')).toBe('85');
        const section = host.querySelector('section')!;
        const press = async (key: string) => {
            slider.dispatchEvent(new KeyboardEvent('keydown', { code: key, key, bubbles: true }));
            await fixture.whenStable();
            fixture.detectChanges();
            expect(host.scrollWidth).toBeLessThanOrEqual(host.clientWidth);
        };
        host.querySelectorAll('label')[2].click();
        await press('Home');
        expect(root.classList.contains('app-dark')).toBe(true);
        expect(new SettingsService().appearance()).toMatchObject({ theme: 'dark', transparency: 0 });
        expect(getComputedStyle(section).backdropFilter).toBe('none');

        host.querySelectorAll('label')[1].click();
        await fixture.whenStable();
        expect(getComputedStyle(host.parentElement!).color).toBe('rgb(16, 51, 50)');
        expect(getComputedStyle(host.querySelector('label')!).color).toBe('rgb(16, 51, 50)');

        TestBed.inject(SettingsService).updateAppearance({ transparency: 50 });
        await fixture.whenStable();
        fixture.detectChanges();
        expect(getComputedStyle(section).backdropFilter).toContain('blur');
        expect(host.querySelector('output')!.textContent.trim()).toBe('50 %');
        const tinted = getComputedStyle(section).backgroundColor;
        const tintedBlur = getComputedStyle(section).backdropFilter;
        await press('End');
        const clear = getComputedStyle(section);
        expect(clear.backgroundColor).not.toBe(tinted);
        expect(clear.backdropFilter).toContain('blur');
        expect(clear.backdropFilter).not.toBe(tintedBlur);
        expect(new SettingsService().appearance()).toMatchObject({ theme: 'light', transparency: 100 });
        expect(root.style.getPropertyValue('--transparency')).toBe('100');
        host.parentElement!.classList.remove('content');
    });
});

describe('Content preferences', () => {
    const signIn = (sub: number) => localStorage.setItem('glotzenheft.account', String(sub));

    beforeEach(() => {
        TestBed.configureTestingModule({ providers: [
            provideHttpClient(), provideHttpClientTesting(), provideOptimus({ theme: { preset: glassPreset } }),
            MessageService, { provide: IT_USER_REPOSITORY, useValue: { logoutOfAccount: vi.fn() } },
        ] });
        class MemoryStorage {
            [key: string]: unknown;
            getItem(key: string) { return this[key] ?? null; }
            setItem(key: string, value: string) { this[key] = value; }
            removeItem(key: string) { delete this[key]; }
        }
        vi.stubGlobal('localStorage', new MemoryStorage());
        signIn(17);
    });

    afterEach(() => vi.unstubAllGlobals());

    const url = '/api/user/settings/sfw';

    function openTab(host: HTMLElement, label: string): void {
        const tabs = [...host.querySelectorAll<HTMLElement>('p-tab')];
        tabs.find(tab => tab.textContent?.trim() === label)!.click();
    }

    it.each([320, 1440])('shows the signed-in account without overflow at %i px', async width => {
        await page.viewport(width, 800);
        const account = TestBed.inject(CurrentAccountService).account;
        const username = 'a'.repeat(180);
        account.set({ id: 17, username, roles: ['ROLE_USER', 'ROLE_ADMIN'], status: 'active' });
        const fixture = TestBed.createComponent(SettingsComponent);
        fixture.detectChanges();
        const section: HTMLElement = fixture.nativeElement.querySelector('.account-summary');
        expect([...section.querySelectorAll('dd')].map(el => el.textContent))
            .toEqual([username, 'Benutzer, Administrator', 'Aktiv']);
        expect(section.scrollWidth).toBeLessThanOrEqual(section.clientWidth);
        expect(section.getClientRects().length).toBeGreaterThan(0);
        openTab(fixture.nativeElement, 'Erscheinungsbild');
        fixture.detectChanges();
        expect(section.getClientRects().length).toBe(0);
        expect(fixture.nativeElement.querySelector('app-appearance-controls').getClientRects().length).toBeGreaterThan(0);
        account.set(null);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.account-summary')).toBeNull();
    });

    it.each(['sessions', 'security-events'])('renders one glass platform in the %s footer', async endpoint => {
        await page.viewport(320, 800);
        TestBed.inject(CurrentAccountService).account.set({ id: 17, username: 'test', roles: ['ROLE_USER'], status: 'active' });
        const fixture = TestBed.createComponent(SettingsComponent);
        const model = fixture.componentInstance;
        (endpoint === 'sessions' ? model.devicesOpen : model.historyOpen).set(true);
        fixture.detectChanges();
        TestBed.inject(HttpTestingController).expectOne('/api/auth/' + endpoint).flush([]);
        await fixture.whenStable();
        const platform = document.querySelector<HTMLElement>('.p-dialog-footer > .glass-form-footer')!;
        expect(platform.querySelector('.footer-row button')).not.toBeNull();
        const wrapper = getComputedStyle(platform.parentElement!);
        expect(wrapper.borderTopWidth).toBe('0px');
        expect(wrapper.backgroundImage).toBe('none');
        expect(wrapper.boxShadow).toBe('none');
        expect(platform.scrollWidth).toBeLessThanOrEqual(platform.clientWidth);
    });

    it.each([320, 1440])('adds and removes a passkey at %i px', async width => {
        await page.viewport(width, 800);
        TestBed.inject(CurrentAccountService).account.set({ id: 17, username: 'test', roles: ['ROLE_USER'], status: 'active' });
        const fixture = TestBed.createComponent(SettingsComponent);
        const http = TestBed.inject(HttpTestingController);
        const url = '/api/auth/passkeys';
        const settle = async () => {
            fixture.detectChanges();
            await fixture.whenStable();
            fixture.detectChanges();
        };
        const enter = (id: string, value: string) => {
            const input = document.getElementById(id) as HTMLInputElement;
            input.value = value;
            input.dispatchEvent(new Event('input'));
        };
        fixture.detectChanges();
        fixture.nativeElement.querySelector('.passkeys-button').click();
        fixture.detectChanges();
        http.expectOne(url).flush({ keys: [], mfa: true, requirePasskeyCode: true });
        await settle();
        const dialog = document.querySelector<HTMLElement>('.passkeys-dialog')!;
        const click = (selector: string) => dialog.querySelector<HTMLButtonElement>(selector)!.click();
        const fits = () => {
            for (const area of dialog.querySelectorAll<HTMLElement>('.glass-form-footer, .p-dialog-content, .key-row')) {
                expect(area.scrollWidth).toBeLessThanOrEqual(area.clientWidth);
            }
        };
        fits();
        click('#pk-extra');
        await settle();
        expect(dialog.textContent).toContain('Zusätzlichen Code ausschalten');
        enter('pk-password', 'test-only');
        enter('pk-code', '123456');
        await settle();
        click('.footer-primary');
        const policy = http.expectOne(url + '/manage');
        expect(policy.request.body).toEqual({ requirePasskeyCode: false, password: 'test-only', code: '123456' });
        policy.flush({});
        await Promise.resolve();
        http.expectOne(url).flush({ keys: [], mfa: true, requirePasskeyCode: false });
        await settle();
        expect(dialog.querySelector<HTMLInputElement>('#pk-extra')!.checked).toBe(false);
        click('.footer-primary');
        await settle();
        fits();
        const username = dialog.querySelector<HTMLInputElement>('#passkey-form input[autocomplete="username"]')!;
        expect(username.value).toBe('test');
        expect(username.hidden).toBe(true);
        expect(dialog.querySelector<HTMLInputElement>('#pk-name')!.form).toBeNull();
        const invalid = () => [...dialog.querySelectorAll('input[aria-invalid="true"]')].map(field => field.id);
        expect(invalid()).toEqual([]);
        click('.footer-primary');
        await settle();
        expect(invalid()).toEqual(['pk-name', 'pk-password', 'pk-code']);
        expect(document.activeElement?.id).toBe('pk-name');
        enter('pk-name', '   ');
        enter('pk-password', 'test-only');
        enter('pk-code', '012345');
        await settle();
        expect(invalid()).toEqual(['pk-name']);
        fits();
        http.expectNone(url + '/manage');
        const label = 'A'.repeat(60);
        enter('pk-name', label);
        await settle();
        expect(invalid()).toEqual([]);
        expect(dialog.querySelector('[role=alert]')).toBeNull();
        const create = vi.spyOn(navigator.credentials, 'create').mockResolvedValue({ type: 'public-key' } as Credential);
        try {
            click('.footer-primary');
            const setup = http.expectOne(url + '/manage');
            expect(setup.request.body).toEqual({ label, password: 'test-only', code: '012345' });
            setup.flush({ token: 'pending', options: { rp: { name: 'localhost' }, challenge: 'YWJj',
                user: { id: 'YWJj', name: 'test', displayName: 'test' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }] } });
            await vi.waitFor(() => expect(create).toHaveBeenCalled());
            const confirm = http.expectOne(url + '/confirm');
            expect(confirm.request.body).toEqual({ token: 'pending', credential: '{"type":"public-key"}' });
            confirm.flush({});
            await Promise.resolve();
            http.expectOne(url).flush({ keys: [{ id: 'id', label }], mfa: true, requirePasskeyCode: false });
            await settle();
            fits();
            click('.key-row button');
            await settle();
            fits();
            enter('pk-password', 'test-only');
            enter('pk-code', '123456');
            await settle();
            click('.footer-danger');
            const remove = http.expectOne(url + '/manage');
            expect(remove.request.body.remove).toBe('id');
            remove.flush({});
            await Promise.resolve();
            http.expectOne(url).flush({ keys: [], mfa: true, requirePasskeyCode: false });
            await settle();
            expect(dialog.textContent).toContain('Passkey entfernt');
            http.verify();
        } finally {
            create.mockRestore();
        }
    });

    it.each([320, 1440])('enrolls an authenticator and displays codes only once at %i px', async width => {
        await page.viewport(width, 800);
        TestBed.inject(CurrentAccountService).account.set({ id: 17, username: 'test', roles: ['ROLE_USER'], status: 'active' });
        const fixture = TestBed.createComponent(SettingsComponent);
        const http = TestBed.inject(HttpTestingController);
        const settle = async () => {
            fixture.detectChanges();
            await fixture.whenStable();
            fixture.detectChanges();
        };
        const enter = (id: string, value: string) => {
            const input = document.getElementById(id) as HTMLInputElement;
            input.value = value;
            input.dispatchEvent(new Event('input'));
        };
        fixture.detectChanges();
        fixture.nativeElement.querySelector('.account-actions .pi-key').closest('button').click();
        fixture.detectChanges();
        http.expectOne('/api/auth/mfa').flush({ enabled: false, remaining: 0 });
        await settle();
        const dialog = document.querySelector<HTMLElement>('.mfa-dialog')!;
        const primary = () => dialog.querySelector<HTMLButtonElement>('.footer-primary')!.click();
        primary();
        await settle();
        enter('mfa-password', 'test-only');
        expect(dialog.querySelector<HTMLInputElement>('input[autocomplete="username"]')?.value).toBe('test');
        await settle();
        primary();
        const setup = http.expectOne('/api/auth/mfa/manage');
        expect(setup.request.body.action).toBe('enable');
        setup.flush({ challenge: 'pending', secret: 'SECRET', qr: 'data:image/png;base64,iVBORw0KGgo=' });
        await settle();
        expect(dialog.querySelector('#mfa-password')).toBeNull();
        expect(dialog.querySelector('details code')?.textContent).toBe('SECRET');
        enter('mfa-first', '012345');
        await settle();
        primary();
        const confirm = http.expectOne('/api/auth/mfa/confirm');
        expect(confirm.request.body).toEqual({ challenge: 'pending', code: '012345' });
        confirm.flush({ codes: Array.from({ length: 10 }, (_, i) => 'ABCDE-12345-ABCDE-1234' + i) });
        await settle();
        expect(dialog.querySelectorAll('li code')).toHaveLength(10);
        expect(dialog.textContent).not.toContain('SECRET');
        for (const area of dialog.querySelectorAll<HTMLElement>('.codes, .glass-form-footer, .p-dialog-content')) {
            expect(area.scrollWidth).toBeLessThanOrEqual(area.clientWidth);
        }
        primary();
        await settle();
        expect(fixture.componentInstance.mfaOpen()).toBe(false);
        http.verify();
    });

    it('confirms an address with a leading zero and clears the password', async () => {
        await page.viewport(320, 800);
        TestBed.inject(CurrentAccountService).account.set({ id: 17, username: 'test', roles: ['ROLE_USER'], status: 'active' });
        const fixture = TestBed.createComponent(SettingsComponent);
        const http = TestBed.inject(HttpTestingController);
        fixture.detectChanges();
        fixture.nativeElement.querySelector('.account-actions .pi-envelope').closest('button').click();
        fixture.detectChanges();
        http.expectOne('/api/auth/email').flush({ address: null, pending: null });
        const host: HTMLElement = fixture.nativeElement.querySelector('app-account-email');
        const settle = async () => {
            await fixture.whenStable();
            fixture.detectChanges();
            await fixture.whenStable();
        };
        const enter = (id: string, value: string) => {
            const input = host.querySelector<HTMLInputElement>('#' + id)!;
            input.value = value;
            input.dispatchEvent(new Event('input'));
        };
        await settle();
        expect(host.querySelector('h3')?.textContent).toBe('E-Mail-Adresse verknüpfen');
        enter('account-email', 'test@example.test');
        enter('email-password', 'test-only');
        await settle();
        host.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
        const request = http.expectOne('/api/auth/email/request');
        expect(request.request.body).toEqual({ email: 'test@example.test', password: 'test-only' });
        request.flush(null, { status: 204, statusText: 'OK' });
        await settle();
        http.expectOne('/api/auth/email').flush({ address: null, pending: 'test@example.test', purpose: 'add', retryAfter: 60 });
        await settle();
        expect(host.querySelector<HTMLButtonElement>('.resend')!.disabled).toBe(true);
        expect(host.querySelector('input[type=password]')).toBeNull();
        expect(host.textContent).toContain('Wenn du test@example.test verwenden kannst');
        expect(host.scrollWidth).toBeLessThanOrEqual(host.clientWidth);
        enter('email-code', '012345');
        await settle();
        host.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
        const verification = http.expectOne('/api/auth/email/verify');
        expect(verification.request.body).toEqual({ code: '012345', purpose: 'add' });
        verification.flush(null, { status: 204, statusText: 'OK' });
        await settle();
        http.expectOne('/api/auth/email').flush({ address: 'test@example.test', pending: null });
        await settle();
        expect(host.querySelector('h3')?.textContent).toBe('E-Mail-Adresse');
        expect(host.textContent).toContain('Bestätigt: test@example.test');
        http.verify();
    });

    it.each([320, 1440])('aligns protection options and requires the removal code at %i px', async width => {
        await page.viewport(width, 800);
        TestBed.inject(CurrentAccountService).account.set({ id: 17, username: 'test', roles: ['ROLE_USER'], status: 'active' });
        const fixture = TestBed.createComponent(SettingsComponent);
        const http = TestBed.inject(HttpTestingController);
        const root = '/api/auth/email';
        const address = 'old@example.test';
        const settle = async () => {
            fixture.detectChanges();
            await fixture.whenStable();
            fixture.detectChanges();
        };
        fixture.detectChanges();
        fixture.nativeElement.querySelector('.account-actions .pi-envelope').closest('button').click();
        await settle();
        http.expectOne(root).flush({ address, protected: true, purpose: null, retryAfter: 0 });
        await settle();
        const host: HTMLElement = fixture.nativeElement.querySelector('app-account-email');
        expect(parseFloat(getComputedStyle(host.closest('.account-summary')!).paddingLeft))
            .toBeLessThanOrEqual(parseFloat(getComputedStyle(document.documentElement).fontSize));
        expect(host.querySelectorAll('input[type=radio]:disabled')).toHaveLength(2);
        for (const radio of host.querySelectorAll<HTMLInputElement>('input[type=radio]')) {
            const row = radio.closest('label')!;
            expect(radio.getBoundingClientRect().width).toBeLessThanOrEqual(24);
            expect(radio.getBoundingClientRect().left - row.getBoundingClientRect().left).toBeLessThan(24);
            expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
        }
        expect(host.scrollWidth).toBeLessThanOrEqual(host.clientWidth);
        host.querySelector<HTMLButtonElement>('.footer-danger')!.click();
        await settle();
        const password = host.querySelector<HTMLInputElement>('#email-password')!;
        password.value = 'example';
        password.dispatchEvent(new Event('input'));
        await settle();
        host.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
        const req = http.expectOne(root + '/manage');
        expect(req.request.body).toEqual({ current: address, action: 'remove', password: 'example' });
        req.flush(null, { status: 202, statusText: 'Accepted' });
        await settle();
        http.expectOne(root).flush({ address, pending: address, protected: true, purpose: 'remove', retryAfter: 42 });
        await settle();
        expect(host.textContent).toContain('42 s');
        expect(host.querySelector('#email-password')).toBeNull();
        const code = host.querySelector<HTMLInputElement>('#email-code')!;
        code.value = '001122';
        code.dispatchEvent(new Event('input'));
        await settle();
        host.querySelector<HTMLButtonElement>('.footer-danger')!.click();
        const verify = http.expectOne(root + '/verify');
        expect(verify.request.body).toEqual({ code: '001122', purpose: 'remove' });
        verify.flush(null);
        await settle();
        http.expectOne(root).flush({ address: null, purpose: null, retryAfter: 0 });
        await settle();
        expect(host.textContent).toContain('E-Mail-Adresse verknüpfen');
        http.verify();
    });

    it('shows local delivery, connection errors and throttling without duplicate sends', async () => {
        TestBed.inject(CurrentAccountService).account.set({ id: 17, username: 'test', roles: ['ROLE_USER'], status: 'active' });
        const fixture = TestBed.createComponent(SettingsComponent);
        const http = TestBed.inject(HttpTestingController);
        fixture.detectChanges();
        openTab(fixture.nativeElement, 'Mailtest');
        fixture.detectChanges();
        const section: HTMLElement = fixture.nativeElement.querySelector('.mail-test');
        const submit = section.querySelector('button')!;
        for (const [status, message] of [[503, 'nicht erreichbar'], [429, 'einer Minute'], [204, 'angenommen']] as const) {
            submit.click();
            submit.click();
            fixture.detectChanges();
            expect(submit.disabled).toBe(true);
            const request = http.expectOne({ method: 'POST', url: '/api/dev/mail-test' });
            expect(request.request.body).toEqual({});
            request.flush(null, { status, statusText: 'Test' });
            await fixture.whenStable();
            fixture.detectChanges();
            expect(section.querySelector('[role=status]')?.textContent).toContain(message);
            expect(submit.disabled).toBe(false);
        }
        http.verify();
    });

    it('saves the account mode and restores local choices after switching it off', async () => {
        await page.viewport(320, 800);
        const fixture = TestBed.createComponent(SettingsComponent);
        const host: HTMLElement = fixture.nativeElement;
        const { sfw, settings } = fixture.componentInstance;
        const http = TestBed.inject(HttpTestingController);
        settings.updateContent({ includeAdult: true, imageMode: 'blur', hideAdultTags: false });
        const settle = async () => {
            fixture.detectChanges();
            await fixture.whenStable();
            fixture.detectChanges();
        };
        await settle();
        openTab(host, 'Suche und Tags');
        await settle();
        const toggle = host.querySelector<HTMLInputElement>('#sfw-mode')!;
        for (const enabled of [true, false]) {
            expect(toggle.disabled).toBe(false);
            expect(sfw.status()).toBe('ready');
            toggle.click();
            fixture.detectChanges();
            const request = http.expectOne({ method: 'PUT', url });
            expect(request.request.body).toEqual({ sfwMode: enabled });
            expect(sfw.busy()).toBe(true);
            const leave = fixture.componentInstance.canLeave();
            request.flush({ sfwMode: enabled });
            expect(await leave).toBe(true);
            expect(sfw.busy()).toBe(false);
            await settle();
            expect(toggle.checked).toBe(enabled);
            expect(host.querySelectorAll('#include-adult, #hide-adult-tags, #image-mode')).toHaveLength(enabled ? 0 : 3);
            expect(host.querySelector('#hide-spoilers')).toBeTruthy();
            expect(host.scrollWidth).toBeLessThanOrEqual(host.clientWidth);
        }
        expect(settings.includeAdult()).toBe(true);
        expect(settings.imageMode()).toBe('blur');
        expect(settings.hideAdultTags()).toBe(false);
        http.verify();
    });

    it('ignores a late response from a previous login and fails closed until retry', async () => {
        const sfw = TestBed.inject(SfwService);
        const http = TestBed.inject(HttpTestingController);
        const previous = sfw.load();
        const old = http.expectOne({ method: 'GET', url });
        signIn(18);
        const current = sfw.load();
        expect(sfw.restricted()).toBe(true);
        http.expectOne(url).flush({ sfwMode: true });
        await current;
        old.flush({ sfwMode: false });
        await previous;
        expect(sfw.enabled()).toBe(true);
        const failed = sfw.save(false);
        http.expectOne(url).flush({}, { status: 500, statusText: 'Error' });
        await failed;
        expect(sfw.status()).toBe('saveError');
        expect(sfw.restricted()).toBe(true);
        const retry = sfw.load();
        http.expectOne(url).flush({ sfwMode: false });
        await retry;
        expect(sfw.restricted()).toBe(false);
        clearAccountData();
        await sfw.load();
        http.verify();
    });

    it.each([320, 1440])('keeps content choices separate per account at %i px', async width => {
        await page.viewport(width, 800);
        const fixture = TestBed.createComponent(SettingsComponent);
        const settings = fixture.componentInstance.settings;
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
        const host: HTMLElement = fixture.nativeElement;
        expect(host.scrollWidth).toBeLessThanOrEqual(host.clientWidth);
        openTab(host, 'Suche und Tags');
        fixture.detectChanges();
        const adult = host.querySelector<HTMLInputElement>('#include-adult')!;
        const spoilers = host.querySelector<HTMLInputElement>('#hide-spoilers')!;
        const adultTags = host.querySelector<HTMLInputElement>('#hide-adult-tags')!;
        expect(adultTags.checked).toBe(true);
        expect(adult.checked).toBe(false);
        expect(spoilers.checked).toBe(true);
        settings.updateContent({ imageMode: 'blur', imageStrength: 0 });
        expect(settings.imageFilter()).toBe('blur(0px)');
        settings.updateContent({ imageStrength: 31 });
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
        expect(host.scrollWidth).toBeLessThanOrEqual(host.clientWidth);
        expect(host.querySelector('.images [role="slider"]')?.getAttribute('aria-valuenow')).toBe('31');
        adult.click();
        expect(settings.hideAdultTags()).toBe(true);
        adultTags.click();
        spoilers.click();
        fixture.detectChanges();
        expect(settings.includeAdult()).toBe(true);
        expect(settings.hideSpoilers()).toBe(false);
        expect(settings.hideAdultTags()).toBe(false);
        clearAccountData();
        signIn(18);
        settings.reloadContent();
        expect(settings.imageMode()).toBe('off');
        expect(settings.includeAdult()).toBe(false);
        expect(settings.hideSpoilers()).toBe(true);
        signIn(17);
        const restored = new SettingsService();
        expect(restored.imageMode()).toBe('blur');
        expect(restored.imageStrength()).toBe(31);
        expect(restored.includeAdult()).toBe(true);
        expect(restored.hideSpoilers()).toBe(false);
        expect(restored.hideAdultTags()).toBe(false);
    });

    it('uses safe defaults for invalid preferences and retains changes when storage fails', () => {
        localStorage.setItem(CONTENT_SETTINGS_PREFIX + 17, '{"includeAdult":"true","hideSpoilers":0}');
        const settings = new SettingsService();
        expect(settings.includeAdult()).toBe(false);
        expect(settings.hideSpoilers()).toBe(true);
        vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new Error('Storage disabled'); });
        settings.updateContent({ includeAdult: true });
        expect(settings.includeAdult()).toBe(true);
        expect(settings.contentStorageError()).toBe(true);
    });
});
