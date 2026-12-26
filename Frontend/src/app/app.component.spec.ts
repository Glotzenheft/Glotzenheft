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

import { provideAppTesting } from '../testing/app-test-providers';
import { TestBed } from '@angular/core/testing';
import { ViewContainerRef } from '@angular/core';
import { By } from '@angular/platform-browser';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { page } from 'vitest/browser';
import { CONTENT_SETTINGS_PREFIX } from './core/constants/device-preferences';
import { SettingsService } from './core/settings/settings.service';
import { SidebarComponent } from './core/layout/sidebar/sidebar.component';
import { UC_IsSearchBarVisible } from './core/use-cases/user/get-is-search-bar-visible.use-case';
import { AppComponent } from './app.component';
import { AccountFormComponent } from './features/auth/account-form.component';

describe('AppComponent', () => {
    beforeEach(async () => {
        await TestBed.configureTestingModule({
            providers: provideAppTesting(),
            imports: [AppComponent],
        }).compileComponents();
    });

    it('should create the app', () => {
        const fixture = TestBed.createComponent(AppComponent);
        fixture.detectChanges();
        const app = fixture.componentInstance;
        expect(app).toBeTruthy();
    });

    it('refreshes content preferences on sign-in and changes in another tab', () => {
        const fixture = TestBed.createComponent(AppComponent);
        fixture.detectChanges();
        const reload = vi.spyOn(TestBed.inject(SettingsService), 'reloadContent');
        for (const key of ['glotzenheft.account', CONTENT_SETTINGS_PREFIX + 17, 'unrelated']) {
            window.dispatchEvent(new StorageEvent('storage', { key }));
        }
        expect(reload).toHaveBeenCalledTimes(2);
    });

    it('should render the sidebar and routed content outlet', () => {
        const fixture = TestBed.createComponent(AppComponent);
        fixture.detectChanges();
        const compiled = fixture.nativeElement as HTMLElement;
        expect(compiled.querySelector('app-sidebar')).toBeTruthy();
        expect(compiled.querySelector('.content router-outlet')).toBeTruthy();
    });

    it.each([320, 1440])('keeps account actions near the usable bottom at %i px', async width => {
        await page.viewport(width, 400);
        const shell = TestBed.createComponent(AppComponent);
        shell.detectChanges();
        const content: HTMLElement = shell.nativeElement.querySelector('.content');
        const outlet = shell.debugElement.query(By.css('router-outlet')).injector.get(ViewContainerRef);
        const form = outlet.createComponent(AccountFormComponent);
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
        for (const mode of ['login', 'register']) {
            form.setInput('mode', mode);
            shell.detectChanges();
            await shell.whenStable();
            content.scrollTop = 0;
            const panel = content.querySelector<HTMLElement>('.account-panel')!;
            const footer = panel.querySelector<HTMLElement>('.glass-form-footer')!;
            expect(parseFloat(getComputedStyle(panel).paddingLeft)).toBeLessThanOrEqual(rem);
            expect(panel.scrollWidth).toBeLessThanOrEqual(panel.clientWidth);
            const gap = content.getBoundingClientRect().bottom - footer.getBoundingClientRect().bottom;
            expect(gap).toBeCloseTo((width <= 850 ? 4.25 : .375) * rem, 0);
            content.scrollTop = content.scrollHeight;
            const links = panel.querySelectorAll('a');
            expect(links[links.length - 1].getBoundingClientRect().bottom).toBeLessThanOrEqual(footer.getBoundingClientRect().top);
        }
    });

    it('keeps the mobile search button square beside four tabs in a narrow bar', () => {
        TestBed.overrideProvider(UC_IsSearchBarVisible, { useValue: { observe: () => of(true) } });
        const fixture = TestBed.createComponent(AppComponent);
        const sidebar = fixture.debugElement.query(By.directive(SidebarComponent));
        sidebar.injector.get(SidebarComponent).width.set(320);
        fixture.detectChanges();

        const bar: HTMLElement = sidebar.nativeElement.querySelector('.nav-bar.mobile');
        bar.style.width = '300px';
        const tabs = bar.querySelector<HTMLElement>('.links')!;
        const search = bar.querySelector<HTMLElement>('.search-toggle')!.getBoundingClientRect();
        expect(tabs.children.length).toBe(4);
        expect(search.height).toBeGreaterThan(0);
        expect(search.width).toBe(search.height);
        expect(tabs.getBoundingClientRect().height).toBe(search.height);
        expect(search.right).toBeLessThanOrEqual(bar.getBoundingClientRect().right + 1);
    });

    it('opens the developer appearance controls beside the sidebar', async () => {
        await page.viewport(1024, 768);
        const fixture = TestBed.createComponent(AppComponent);
        fixture.detectChanges();
        const host: HTMLElement = fixture.nativeElement;
        host.querySelector<HTMLButtonElement>('[popovertarget="quick-appearance"]')!.click();
        const panel = host.querySelector<HTMLElement>('#quick-appearance')!;
        expect(panel.matches(':popover-open')).toBe(true);
        expect(panel.getBoundingClientRect().left).toBeGreaterThanOrEqual(
            host.querySelector('.rail')!.getBoundingClientRect().right,
        );
        expect(panel.scrollWidth).toBeLessThanOrEqual(panel.clientWidth);
        expect(panel.querySelectorAll('input:checked')).toHaveLength(1);
        expect(panel.querySelectorAll('[role=slider]')).toHaveLength(1);
        const settings = TestBed.inject(SettingsService);
        const update = vi.spyOn(settings, 'updateAppearance').mockImplementation(() => {});
        panel.querySelectorAll('label')[2].click();
        expect(update).toHaveBeenCalledWith({ theme: 'dark' });
    });

    it.each([320, 850, 851, 1440])('keeps navigation and search inside the viewport at %i px', async width => {
        await page.viewport(width, 800);
        TestBed.overrideProvider(UC_IsSearchBarVisible, { useValue: { observe: () => of(true) } });
        const fixture = TestBed.createComponent(AppComponent);
        fixture.detectChanges();
        const sidebar = fixture.debugElement.query(By.directive(SidebarComponent));
        const component: SidebarComponent = sidebar.componentInstance;
        const nav: HTMLElement = sidebar.nativeElement.querySelector('.nav-bar');
        expect(nav.classList.contains('mobile')).toBe(width <= 850);
        expect(component.accountMenu().some(item => item.routerLink === '/settings')).toBe(true);
        for (const open of [false, true, false]) {
            component.toggleSearch(open);
            const control = nav.querySelector<HTMLElement>(open ? '.search-row' : '.search-toggle')!;
            if (open) {
                expect(getComputedStyle(control).backgroundImage).not.toBe('none');
                for (const element of control.querySelectorAll('form, input')) {
                    const style = getComputedStyle(element);
                    expect(style.backgroundImage).toBe('none');
                    expect(style.backgroundColor).toBe('rgba(0, 0, 0, 0)');
                    expect(style.boxShadow).toBe('none');
                }
            }
            const bounds = control.getBoundingClientRect();
            expect(bounds.width).toBeGreaterThan(0);
            expect(bounds.left).toBeGreaterThanOrEqual(0);
            expect(bounds.right).toBeLessThanOrEqual(width + 1);
            expect(nav.scrollWidth).toBeLessThanOrEqual(nav.clientWidth + 1);
        }
    });
});
