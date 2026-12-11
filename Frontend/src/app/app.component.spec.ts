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
import { By } from '@angular/platform-browser';
import { of } from 'rxjs';
import { SidebarComponent } from './core/layout/sidebar/sidebar.component';
import { UC_IsSearchBarVisible } from './core/use-cases/user/get-is-search-bar-visible.use-case';
import { AppComponent } from './app.component';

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

    it('should render the sidebar and routed content outlet', () => {
        const fixture = TestBed.createComponent(AppComponent);
        fixture.detectChanges();
        const compiled = fixture.nativeElement as HTMLElement;
        expect(compiled.querySelector('app-sidebar')).toBeTruthy();
        expect(compiled.querySelector('.content router-outlet')).toBeTruthy();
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
});
