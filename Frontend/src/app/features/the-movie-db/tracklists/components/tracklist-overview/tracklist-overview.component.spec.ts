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
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { page } from 'vitest/browser';
import { vi } from 'vitest';
import { restoreTracklistPreferences } from '../tracklist-query';
import { clearAccountData } from '../../../../../core/constants/device-preferences';
import { TracklistOverviewComponent } from './tracklist-overview.component';

describe('TracklistOverviewComponent', () => {
    const row = {
        id: 1,
        tracklistName: 'Erste Sichtung',
        mediaType: 'tv',
        mediaId: 7,
        tracklistStatus: 'watching',
        tracklistRating: 9,
        mediaSeasonNumber: 2,
        watchedEpisodes: 3,
        mediaSeasonEpisodeCount: 8,
        tags: [{ id: 42, tagName: 'Favoriten', color: '#123456' }],
    };
    let http: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(),
                provideHttpClientTesting(),
                provideNoopAnimations(),
                provideRouter([
                    {
                        path: 'tracklists',
                        component: TracklistOverviewComponent,
                        canActivate: [restoreTracklistPreferences],
                    },
                    { path: 'away', children: [] },
                ]),
            ],
        });
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        http.verify();
    });

    function request(number: number) {
        return http.expectOne(
            (req) =>
                req.method === 'GET' &&
                req.url === '/api/tracklists/overview' &&
                req.params.get('page') === String(number),
        );
    }

    it('requests filtered pages, displays tag links and keeps existing cards while retrying', async () => {
        await page.viewport(360, 800);
        const harness = await RouterTestingHarness.create(
            '/tracklists?status=watching,completed&mediaType=tv&rating=9&sortBy=episodeCount&sortOrder=desc',
        );
        const host = harness.routeNativeElement!;
        const first = request(1);
        const params = first.request.params;
        expect(params.getAll('status[]')).toEqual(['watching', 'completed']);
        expect(params.get('mediaType[]')).toBe('tv');
        expect(params.get('rating[]')).toBe('9');
        expect(params.get('sortBy')).toBe('episodeCount');
        expect(params.get('sortOrder')).toBe('desc');
        first.flush({
            items: Array.from({ length: 24 }, (_, index) => ({ ...row, id: index + 1 })),
            total: 99,
            filtered: 25,
        });
        harness.detectChanges();
        expect(host.querySelectorAll('p-card')).toHaveLength(24);
        expect(host.querySelector('.tracklist-count')!.textContent).toMatch(/25 von\s+99 Tracklisten/);
        const card = host.querySelector('p-card')!;
        expect(card.textContent).toContain('3 / 8 Ep.');
        expect(card.querySelector('.tag-scroll a')!.textContent).toContain('Favoriten');
        expect(card.querySelector('.poster-action')).toBeNull();
        const split = card.querySelector<HTMLElement>('.tag-action.action-tile')!;
        expect(split.querySelectorAll('button')).toHaveLength(2);
        expect(getComputedStyle(split.querySelector('button')!).backgroundColor).toBe('rgba(0, 0, 0, 0)');
        expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth);
        host.querySelector<HTMLButtonElement>('.load-more')!.click();
        request(2).flush({}, { status: 500, statusText: 'Error' });
        harness.detectChanges();
        host.querySelector<HTMLButtonElement>('[role="alert"] button')!.click();
        request(2).flush({ items: [{ ...row, id: 25 }], total: 99, filtered: 25 });
        harness.detectChanges();
        expect(host.querySelectorAll('p-card')).toHaveLength(25);
        expect(host.querySelector('p-card')).toBe(card);
        expect(host.querySelector('.load-more')).toBeNull();
    });

    it('cancels the previous request and restarts the search on page one', async () => {
        const harness = await RouterTestingHarness.create('/tracklists');
        const pending = request(1);
        await harness.navigateByUrl('/tracklists?search=Neue');
        expect(pending.cancelled).toBe(true);
        await harness.navigateByUrl('/tracklists?search=Neuer');
        const search = await vi.waitFor(() => request(1));
        expect(search.request.params.get('search')).toBe('Neuer');
        search.flush({ items: [], total: 25, filtered: 0 });
        harness.detectChanges();
        expect(harness.routeNativeElement!.textContent).toContain('Keine Treffer');
    });

    it('dismisses the keyboard on Enter without clearing or repeating the completed search', async () => {
        const harness = await RouterTestingHarness.create('/tracklists?search=Serie');
        const search = await vi.waitFor(() => request(1));
        search.flush({ items: [row], total: 3, filtered: 1 });
        harness.detectChanges();
        const input = harness.routeNativeElement!.querySelector<HTMLInputElement>('.tracklist-search')!;
        input.focus();
        expect(document.activeElement).toBe(input);
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
        await harness.fixture.whenStable();
        expect(document.activeElement).not.toBe(input);
        expect(input.value).toBe('Serie');
        expect(harness.routeNativeElement!.querySelectorAll('p-card')).toHaveLength(1);
    });

    it('restores filters and sorting per account before loading and respects reset and explicit links', async () => {
        const values: Record<string, string> = {};
        vi.stubGlobal(
            'localStorage',
            Object.defineProperties(values, {
                getItem: { value: (key: string) => values[key] ?? null },
                setItem: { value: (key: string, value: string) => (values[key] = value) },
                removeItem: { value: (key: string) => delete values[key] },
            }),
        );
        const login = (sub: number) =>
            localStorage.setItem('token', 'header.' + btoa(JSON.stringify({ sub })) + '.signature');
        const empty = { items: [], filtered: 0, total: 5 };
        login(17);
        const harness = await RouterTestingHarness.create(
            '/tracklists?status=watching&mediaType=tv&rating=9,unrated&sortBy=releaseDate&sortOrder=desc&search=Serie',
        );
        (await vi.waitFor(() => request(1))).flush(empty);
        await harness.navigateByUrl('/away');
        clearAccountData();
        login(18);
        await harness.navigateByUrl('/tracklists');
        const other = request(1);
        expect(other.request.params.get('status[]')).toBeNull();
        other.flush(empty);
        await harness.navigateByUrl('/away');
        login(17);
        await harness.navigateByUrl('/tracklists');
        const restored = request(1);
        const params = restored.request.params;
        expect(params.get('status[]')).toBe('watching');
        expect(params.get('mediaType[]')).toBe('tv');
        expect(params.getAll('rating[]')).toEqual(['9', 'unrated']);
        expect(params.get('sortBy')).toBe('releaseDate');
        expect(params.get('sortOrder')).toBe('desc');
        expect(params.get('search')).toBe('');
        restored.flush(empty);
        await harness.navigateByUrl('/away');
        await harness.navigateByUrl('/tracklists?status=completed');
        const explicit = request(1);
        expect(explicit.request.params.get('status[]')).toBe('completed');
        explicit.flush(empty);
        harness.detectChanges();
        harness.routeNativeElement!.querySelector<HTMLButtonElement>('.reset-filters')!.click();
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(TestBed.inject(Router).url).toBe('/tracklists');
        request(1).flush(empty);
        await harness.navigateByUrl('/away');
        await harness.navigateByUrl('/tracklists');
        const reset = request(1);
        expect(reset.request.params.get('status[]')).toBeNull();
        reset.flush(empty);
    });
});
