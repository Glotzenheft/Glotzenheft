import { TestBed } from '@angular/core/testing';
import { provideOptimus } from '@openng/optimus-ui/config';
import { page } from 'vitest/browser';
import { WelcomeComponent } from './features/welcome/welcome.component';
import { LoginComponent } from '../features/start/login/login.component';
import { RegisterComponent } from '../features/start/register/register.component';
import { ResetPasswordComponent } from '../features/start/reset-password/reset-password.component';
import { provideAppTesting } from '../testing/app-test-providers';
import { glassPreset } from './core/layout/glass-preset';

describe('Account forms', () => {
    it.each([true, false])('draws the welcome button shadow only on the rounded control (guest: %s)', async guest => {
        TestBed.configureTestingModule({
            providers: [...provideAppTesting(), provideOptimus({ theme: { preset: glassPreset } })],
        });
        const fixture = TestBed.createComponent(WelcomeComponent);
        fixture.componentInstance.areLoginButtonsVisible = guest;
        fixture.detectChanges();
        await fixture.whenStable();
        const host: HTMLElement = fixture.nativeElement;
        const buttons = host.querySelectorAll('p-button');
        expect(buttons).toHaveLength(guest ? 2 : 1);
        for (const wrapper of buttons) {
            expect(getComputedStyle(wrapper).boxShadow).toBe('none');
            expect(getComputedStyle(wrapper.querySelector('button')!).boxShadow).not.toBe('none');
        }
    });

    for (const component of [LoginComponent, RegisterComponent, ResetPasswordComponent]) {
        it.each([320, 1280])(`${component.name} keeps fields and actions inside the panel at %i px`, async width => {
            await page.viewport(width, 800);
            TestBed.configureTestingModule({
                providers: [...provideAppTesting(), provideOptimus({ theme: { preset: glassPreset } })],
            });
            const fixture = TestBed.createComponent<unknown>(component);
            fixture.detectChanges();
            await fixture.whenStable();
            const host: HTMLElement = fixture.nativeElement;
            const form = host.querySelector('form')!;
            const panel = form.parentElement!;
            expect(getComputedStyle(panel).backgroundImage).toContain('gradient');
            expect(panel.scrollWidth).toBeLessThanOrEqual(panel.clientWidth + 1);
            for (const field of form.querySelectorAll('input, .loginActions button')) {
                expect(field.getBoundingClientRect().right).toBeLessThanOrEqual(panel.getBoundingClientRect().right + 1);
            }
        });
    }
});
