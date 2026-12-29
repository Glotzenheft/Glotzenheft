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
import { Component, ViewContainerRef } from '@angular/core';
import { By } from '@angular/platform-browser';
import { vi } from 'vitest';
import { page } from 'vitest/browser';
import { CONTENT_SETTINGS_PREFIX } from './core/constants/device-preferences';
import { SettingsService } from './core/settings/settings.service';
import { SidebarComponent } from './core/layout/sidebar/sidebar.component';
import { AppComponent } from './app.component';
import { AccountFormComponent } from './features/auth/account-form.component';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { HttpTestingController } from '@angular/common/http/testing';
import { SiteService } from './core/settings/site.service';
import { CurrentAccountService } from './core/auth/current-account.service';
import { authGuard } from './core/auth/auth.guard';
import { ADMIN_ROUTES } from './features/admin/admin.routes';

@Component({template:'Startseite'})
class Landing {}

it.each([false,true])('allows only login or administration during maintenance (admin: %s)', async admin => {
    TestBed.configureTestingModule({providers:[...provideAppTesting(),provideRouter([
        {path:'',component:Landing},
        {path:'auth/login',component:AccountFormComponent,data:{mode:'login'},canActivate:[authGuard]},
        {path:'admin',children:ADMIN_ROUTES,canActivate:[authGuard]},
    ],withComponentInputBinding())]});
    const router = TestBed.inject(Router);
    const http = TestBed.inject(HttpTestingController);
    TestBed.inject(SiteService).maintenance();
    const fixture = TestBed.createComponent(AppComponent);
    const host: HTMLElement = fixture.nativeElement;
    const tick = async () => {
        await new Promise(resolve=>setTimeout(resolve,0));
        fixture.detectChanges();
    };
    try {
        fixture.detectChanges();
        await router.navigateByUrl('/');
        await tick();
        expect(host.textContent).toContain('Glotzenheft wird gewartet');
        expect(host.querySelector('app-sidebar')).toBeNull();
        expect(host.textContent).not.toContain('Startseite');
        const access = router.navigateByUrl('/admin');
        for (let i=0;i<2;i++) {
            await tick();
            http.expectOne('/api/auth/me').flush({},{status:401,statusText:'Unauthorized'});
        }
        await access;
        await tick();
        expect(host.textContent).toContain('Einloggen');
        expect(host.textContent).not.toContain('Passwort vergessen');
        const login: AccountFormComponent = fixture.debugElement.query(By.directive(AccountFormComponent)).componentInstance;
        login.username = 'Ada';
        login.current = 'Beispiel';
        const submitted = login.submit();
        http.expectOne('/api/login').flush({id:17,username:'Ada'});
        await tick();
        http.expectOne('/api/auth/me').flush({id:17,username:'Ada',status:'active',roles:admin ? ['ROLE_ADMIN'] : ['ROLE_USER']});
        await submitted;
        await tick();
        if (admin) {
            http.expectOne('/api/user/settings/sfw').flush({sfwMode:true});
            http.expectOne('/api/admin/access').flush({until:0});
            await tick();
            expect(host.textContent).toContain('Adminbereich freigeben');
        } else {
            expect(host.textContent).toContain('Abmelden');
            expect(host.querySelector('app-sidebar,app-account-form,app-admin')).toBeNull();
            http.expectNone('/api/user/settings/sfw');
            const refresh = TestBed.inject(SiteService).refresh();
            http.expectOne('/api/site').flush({maintenance:false,registration:'open',notice:'',rememberDays:30});
            await tick();
            http.expectOne('/api/user/settings/sfw').flush({sfwMode:true});
            await refresh;
            await tick();
            expect(host.textContent).toContain('Startseite');
            expect(host.querySelector('app-sidebar')).toBeTruthy();
        }
        http.verify();
    } finally {
        localStorage.removeItem('glotzenheft.account');
        localStorage.removeItem('username');
    }
});

describe('AppComponent', () => {
    afterEach(() => localStorage.removeItem('glotzenheft.account'));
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

    it('shows a dedicated sidebar entry only to administrators', async () => {
        await page.viewport(1440,850);
        localStorage.setItem('glotzenheft.account','17.current');
        const fixture = TestBed.createComponent(AppComponent);
        const account = TestBed.inject(CurrentAccountService).account;
        const user = {id:17,username:'Ada',status:'active' as const,roles:['ROLE_USER']};
        const link = () => fixture.nativeElement.querySelector('.rail a[href="/admin"]');
        account.set(user);
        fixture.detectChanges();
        expect(link()).toBeNull();
        account.set({...user,roles:['ROLE_USER','ROLE_ADMIN'], access:{
            plan:{id:2,name:'Premium',description:'',icon:'star',badge:'gold'},
            planId:2,startsAt:1,expiresAt:null,refreshAt:null,features:{},
            testGroups:[{name:'Alpha',badge:'#112233'}, {name:'Beta',badge:'#334455'}],
        }});
        fixture.detectChanges();
        expect(link()?.textContent).toContain('Administration');
        expect(fixture.nativeElement.querySelector('.identity')?.textContent).toContain('Premium');
        const tester = fixture.nativeElement.querySelector('.identity .tag-pill:last-child');
        expect(tester.textContent).toContain('Tester');
        expect(tester.getAttribute('aria-label')).toBe('Alpha, Beta');
        expect(tester.style.getPropertyValue('--tag-color')).toBe('');
        expect(fixture.nativeElement.querySelector('.search-toggle')).toBeNull();
        expect(fixture.nativeElement.querySelector('.identity strong')?.textContent).toBe('Ada');
        account.set(null);
        fixture.detectChanges();
        expect(link()).toBeNull();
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
        localStorage.setItem('glotzenheft.account','17.current');
        const fixture = TestBed.createComponent(AppComponent);
        fixture.detectChanges();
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

    it('keeps the signed-in menu aligned and both profile badges on one line', async () => {
        await page.viewport(1024, 768);
        localStorage.setItem('glotzenheft.account','17.current');
        const fixture = TestBed.createComponent(AppComponent);
        const account = TestBed.inject(CurrentAccountService).account;
        const show = (name:string, group:string) => {
            account.set({
                id:17, username:'SymfonyTester26', status:'active', roles:['ROLE_USER'],
                access:{plan:{id:2,name,description:'',icon:'star',badge:'none'},
                    planId:2,startsAt:1,expiresAt:null,refreshAt:null,features:{},
                    testGroups:[{name:group,badge:'none'}]},
            });
            fixture.detectChanges();
        };
        show('Gefangener','Beta Tester');
        const host: HTMLElement = fixture.nativeElement;
        const tile = host.querySelector<HTMLButtonElement>('.profile')!;
        const menu = host.querySelector<HTMLElement>('#profile-options')!;
        const badges = tile.querySelectorAll<HTMLElement>('.tag-pill');
        const height = tile.offsetHeight;
        expect(badges).toHaveLength(2);
        expect(badges[0].offsetTop).toBe(badges[1].offsetTop);
        for (const label of tile.querySelectorAll<HTMLElement>('.tag-pill span')) {
            expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth);
        }
        tile.click();
        expect(menu.offsetWidth).toBe(tile.offsetWidth);
        expect(menu.scrollWidth).toBeLessThanOrEqual(menu.clientWidth);
        menu.hidePopover();
        show('Langer Tarifname '.repeat(3),'Langer Gruppenname '.repeat(3));
        expect(tile.offsetHeight).toBe(height);
        expect(tile.scrollWidth).toBeLessThanOrEqual(tile.clientWidth);
    });

    it('opens the appearance controls beside the sidebar', async () => {
        await page.viewport(1024, 768);
        const fixture = TestBed.createComponent(AppComponent);
        fixture.detectChanges();
        const host: HTMLElement = fixture.nativeElement;
        const profile = host.querySelector<HTMLButtonElement>('.profile')!;
        profile.click();
        const menu = host.querySelector<HTMLElement>('#profile-options')!;
        expect(menu.matches(':popover-open')).toBe(true);
        expect(menu.offsetWidth).toBe(profile.offsetWidth);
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
        localStorage.setItem('glotzenheft.account','17.current');
        const fixture = TestBed.createComponent(AppComponent);
        TestBed.inject(CurrentAccountService).account.set({
            id:17,username:'Ada'.repeat(32),status:'active',roles:['ROLE_USER'],
            access:{plan:{id:2,name:'Premium'.repeat(8),description:'',icon:'star',badge:'gold'},
                planId:2,startsAt:1,expiresAt:null,refreshAt:null,features:{'search.movies':{name:'Filme',mode:'granted'}}},
        });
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
