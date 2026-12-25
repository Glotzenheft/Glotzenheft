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

import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { Router } from '@angular/router';
import { clearAccountData, MOBILE_TAB_KEY } from '../../../core/constants/device-preferences';
import { SfwService } from '../../../core/settings/sfw.service';
import { SearchHistoryService } from './search-history.service';
import { GlobalMediaSearchComponent } from './global-media-search.component';

describe('GlobalMediaSearchComponent', () => {
    for (const mobile of [true, false]) {
        it(`submits the query and ${mobile ? 'dismisses mobile input' : 'retains desktop focus'}`, () => {
            const navigate = vi.fn();
            TestBed.configureTestingModule({ providers: [{ provide: Router, useValue: { navigate } }] });
            const fixture = TestBed.createComponent(GlobalMediaSearchComponent);
            fixture.componentRef.setInput('dismissKeyboardOnSubmit', mobile);
            fixture.detectChanges();
            const field: HTMLInputElement = fixture.nativeElement.querySelector('input');
            field.value = '   ';
            field.form!.requestSubmit();
            expect(navigate).not.toHaveBeenCalled();
            field.value = ' Solaris ';
            fixture.componentInstance.focus();
            expect(document.activeElement).toBe(field);
            field.form!.requestSubmit();

            expect(navigate).toHaveBeenCalledWith(['/media/multi-search'], { queryParams: { q: 'Solaris' } });
            expect(navigate).toHaveBeenCalledOnce();
            expect(field.value).toBe(' Solaris ');
            expect(document.activeElement === field).toBe(!mobile);
        });
    }
});

describe('Local search history', () => {
    const navigate = vi.fn();
    const token = (sub: number) => 'header.' + btoa(JSON.stringify({ sub })).replace(/=+$/, '') + '.signature';

    beforeEach(() => {
        navigate.mockClear();
        const values: Record<string, string> = {};
        vi.stubGlobal('localStorage', Object.defineProperties(values, {
            getItem: { value: (key: string) => values[key] ?? null },
            setItem: { value: (key: string, value: string) => { values[key] = value; } },
            removeItem: { value: (key: string) => { delete values[key]; } },
        }));
        localStorage.setItem('token', token(17));
        TestBed.configureTestingModule({ providers: [{ provide: Router, useValue: { navigate } }] });
    });

    afterEach(() => vi.unstubAllGlobals());

    it('preserves ten distinct recent searches per account across sign-ins', () => {
        const history = new SearchHistoryService();
        for (let i = 1; i <= 12; i++) history.remember('Film ' + i);
        history.remember('FILM 8');
        expect(history.read()).toHaveLength(10);
        expect(history.read().slice(0, 2)).toEqual(['FILM 8', 'Film 12']);
        expect(history.read()).not.toContain('Film 8');
        expect(history.read()).not.toContain('Film 2');

        localStorage.setItem(MOBILE_TAB_KEY, 'test-tab');
        localStorage.setItem('username', 'guest');
        clearAccountData();
        expect(localStorage.getItem('token')).toBeNull();
        expect(localStorage.getItem('username')).toBeNull();
        expect(localStorage.getItem(MOBILE_TAB_KEY)).toBe('test-tab');
        expect(history.read()).toEqual([]);
        localStorage.setItem('token', token(18));
        expect(history.read()).toEqual([]);
        history.remember('Andere Suche');
        history.clear();
        localStorage.setItem('token', token(17));
        expect(history.read()[0]).toBe('FILM 8');
    });

    it('filters only submitted terms locally, repeats a search and allows removal', () => {
        const fixture = TestBed.createComponent(GlobalMediaSearchComponent);
        const root = fixture.nativeElement as HTMLElement;
        fixture.detectChanges();
        const field = root.querySelector('input')!;
        for (const q of ['Solaris', '  Fallout  ']) {
            field.value = q;
            field.form!.requestSubmit();
        }
        field.click();
        fixture.detectChanges();
        expect(root.querySelectorAll('.repeat')).toHaveLength(2);
        field.value = 'SOL';
        field.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        expect(root.querySelectorAll('.repeat')).toHaveLength(1);
        expect(navigate).toHaveBeenCalledTimes(2);
        root.querySelector<HTMLButtonElement>('.repeat')!.click();
        fixture.detectChanges();
        expect(field.value).toBe('Solaris');
        expect(navigate).toHaveBeenLastCalledWith(['/media/multi-search'], { queryParams: { q: 'Solaris' } });
        expect(root.querySelector('.history')).toBeNull();

        field.click();
        fixture.detectChanges();
        root.querySelector<HTMLButtonElement>('.entry button:last-child')!.click();
        fixture.detectChanges();
        expect(root.querySelector('.repeat')?.textContent?.trim()).toBe('Fallout');
        root.querySelector<HTMLButtonElement>('.history-head button')!.click();
        fixture.detectChanges();
        expect(root.querySelector('.history')).toBeNull();
        expect(new SearchHistoryService().read()).toEqual([]);
        expect(navigate).toHaveBeenCalledTimes(3);
    });

    it('clears the previous query and pauses history without deleting it in SFW mode', () => {
        const restricted = signal(false);
        TestBed.overrideProvider(SfwService, { useValue: { restricted } });
        const history = new SearchHistoryService();
        history.remember('Solaris');
        const fixture = TestBed.createComponent(GlobalMediaSearchComponent);
        fixture.detectChanges();
        const field: HTMLInputElement = fixture.nativeElement.querySelector('input');
        field.value = 'Solaris';
        field.focus();
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.history')).toBeTruthy();
        restricted.set(true);
        fixture.detectChanges();
        expect(field.value).toBe('');
        field.click();
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.history')).toBeNull();
        field.value = 'Test';
        field.form!.requestSubmit();
        expect(history.read()).toEqual(['Solaris']);
    });

    it('dismisses the history on Escape and outside pointer events', () => {
        new SearchHistoryService().remember('Solaris');
        const fixture = TestBed.createComponent(GlobalMediaSearchComponent);
        fixture.detectChanges();
        const field = fixture.nativeElement.querySelector('input');
        fixture.componentInstance.focus();
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.history')).toBeTruthy();
        field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.history')).toBeNull();
        field.click();
        fixture.detectChanges();
        document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.history')).toBeNull();
    });

    it('does not use a shared fallback when storage or identity is missing', () => {
        const history = new SearchHistoryService();
        localStorage.setItem('token', 'invalid');
        history.remember('Private');
        expect(history.read()).toEqual([]);
        vi.stubGlobal('localStorage', undefined);
        expect(() => history.remember('Private')).not.toThrow();
        expect(history.read()).toEqual([]);
    });
});
