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
import { createTracklistResponse } from '../../../media/testing/media-detail.fixtures';
import { SfwService } from '../../../../../core/settings/sfw.service';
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
        const previous = request(1);
        await harness.navigateByUrl('/tracklists?search=Neuer');
        expect(previous.cancelled).toBe(true);
        const search = request(1);
        expect(search.request.params.get('search')).toBe('Neuer');
        search.flush({ items: [], total: 25, filtered: 0 });
        harness.detectChanges();
        expect(harness.routeNativeElement!.textContent).toContain('Keine Treffer');
    });

    it('only submits drafts on Enter or magnifier click and keeps focus when clearing the field', async () => {
        const harness = await RouterTestingHarness.create('/tracklists');
        const host = harness.routeNativeElement!;
        const input = host.querySelector<HTMLInputElement>('.tracklist-search')!;
        const settle = async () => {
            harness.detectChanges();
            await harness.fixture.whenStable();
            harness.detectChanges();
        };
        const results = { items: [row], total: 1, filtered: 1 };
        request(1).flush(results);
        await settle();
        host.querySelector<HTMLButtonElement>('.search-toggle')!.click();
        input.value = 'Frieren';
        input.dispatchEvent(new Event('input'));
        await settle();
        expect(TestBed.inject(Router).url).toBe('/tracklists');
        http.expectNone(() => true);
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
        await settle();
        expect(document.activeElement).not.toBe(input);
        const first = request(1);
        expect(first.request.params.get('search')).toBe('Frieren');
        first.flush(results);
        host.querySelector<HTMLButtonElement>('.search-clear')!.click();
        await settle();
        expect(input.value).toBe('');
        expect(document.activeElement).toBe(input);
        expect(TestBed.inject(Router).url).toBe('/tracklists?search=Frieren');
        http.expectNone(() => true);
        input.value = 'Serie';
        input.dispatchEvent(new Event('input'));
        await settle();
        http.expectNone(() => true);
        host.querySelector<HTMLButtonElement>('.search-submit')!.click();
        await settle();
        expect(document.activeElement).not.toBe(input);
        const second = request(1);
        expect(second.request.params.get('search')).toBe('Serie');
        second.flush(results);
    });

    it('dismisses the keyboard on Enter without clearing or repeating the completed search', async () => {
        const harness = await RouterTestingHarness.create('/tracklists?search=Serie');
        const search = request(1);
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

    function stubAccountStorage() {
        const values: Record<string, string> = {};
        vi.stubGlobal(
            'localStorage',
            Object.defineProperties(values, {
                getItem: { value: (key: string) => values[key] ?? null },
                setItem: { value: (key: string, value: string) => (values[key] = value) },
                removeItem: { value: (key: string) => delete values[key] },
            }),
        );
        return (sub: number) =>
            localStorage.setItem('token', 'header.' + btoa(JSON.stringify({ sub })) + '.signature');
    }

    it('excludes adult filters from queries, saved preferences and the SFW dialog', async () => {
        stubAccountStorage()(17);
        const key = 'glotzenheft.tracklists.overview.v1.17';
        localStorage.setItem(key, 'features=adult');
        const sfw = TestBed.inject(SfwService);
        const loading = sfw.load();
        http.expectOne('/api/user/settings/sfw').flush({ sfwMode: true });
        await loading;
        const harness = await RouterTestingHarness.create('/tracklists?features=adult,poster&exclude=adult');
        const first = request(1);
        expect(first.request.params.getAll('features[]')).toEqual(['poster']);
        expect(first.request.params.has('exclude[]')).toBe(false);
        first.flush({ items: [], total: 1, filtered: 0 });
        harness.detectChanges();
        harness.routeNativeElement!.querySelector<HTMLButtonElement>('.filter-toggle')!.click();
        harness.detectChanges();
        await harness.fixture.whenStable();
        const dialog = document.querySelector('.tracklist-filter-dialog')!;
        expect(dialog.querySelector('[data-value="poster"]')).not.toBeNull();
        expect(dialog.querySelector('[data-value="adult"]')).toBeNull();
        expect(localStorage.getItem(key)).toBe('features=adult');
        expect(localStorage.getItem(key + '.sfw')).toBe('features=poster');
    });

    it('remembers card view settings separately per account without reloading the results', async () => {
        const login = stubAccountStorage();
        login(17);
        const harness = await RouterTestingHarness.create('/tracklists');
        const result = { items: [{ ...row, mediaName: 'Serie' }], filtered: 1, total: 1 };
        const buttons = () => harness.routeNativeElement!.querySelectorAll<HTMLElement>('.desktop-view p-togglebutton');
        const selected = () => Array.from(buttons()).filter(b => b.ariaPressed === 'true').map(b => b.textContent?.trim());
        const settle = async () => {
            harness.detectChanges();
            await harness.fixture.whenStable();
            harness.detectChanges();
        };
        request(1).flush(result);
        await settle();
        buttons()[1].click();
        buttons()[3].click();
        await settle();
        expect(selected()).toEqual(['Medium', 'Staffel']);
        expect(harness.routeNativeElement!.querySelector('.tracklist-title')?.textContent).toContain('Serie');
        expect(TestBed.inject(Router).url).toBe('/tracklists');
        for (const account of [18, 17]) {
            await harness.navigateByUrl('/away');
            clearAccountData();
            login(account);
            await harness.navigateByUrl('/tracklists');
            request(1).flush(result);
            await settle();
            expect(selected()).toEqual(account === 18 ? ['Trackliste', 'Eigenes'] : ['Medium', 'Staffel']);
        }
    });

    it('restores filters and sorting per account before loading and respects reset and explicit links', async () => {
        const login = stubAccountStorage();
        const empty = { items: [], filtered: 0, total: 5 };
        login(17);
        const harness = await RouterTestingHarness.create(
            '/tracklists?status=watching&mediaType=tv&rating=9,unrated&features=tags,language&exclude=subtitle,completed&sortBy=releaseDate&sortOrder=desc&search=Serie',
        );
        request(1).flush(empty);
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
        expect(params.getAll('features[]')).toEqual(['tags', 'language']);
        expect(params.getAll('exclude[]')).toEqual(['subtitle', 'completed']);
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

    it('sends one request for a filter draft and discards unconfirmed changes', async () => {
        const harness = await RouterTestingHarness.create('/tracklists?sortBy=tagCount');
        const host = harness.routeNativeElement!;
        const empty = { items: [], total: 5, filtered: 0 };
        request(1).flush(empty);
        const settle = async () => {
            harness.detectChanges();
            await harness.fixture.whenStable();
            harness.detectChanges();
        };
        const open = async () => {
            host.querySelector<HTMLButtonElement>('.filter-toggle')!.click();
            await settle();
            return document.querySelector<HTMLElement>('.tracklist-filter-dialog')!;
        };
        const dialog = await open();
        const click = (key: string) =>
            dialog.querySelector<HTMLButtonElement>(`[data-value="${key}"]`)!.click();
        click('watching');
        click('watching');
        click('subtitle');
        click('customPoster');
        click('customPoster');
        click('customPoster');
        click('episodeRange');
        click('tags');
        await settle();
        http.expectNone((req) => req.url === '/api/tracklists/overview');
        dialog.querySelector<HTMLButtonElement>('.filter-actions .apply')!.click();
        await settle();
        const filtered = request(1);
        expect(filtered.request.params.getAll('features[]')).toEqual(['subtitle', 'tags', 'episodeRange']);
        expect(filtered.request.params.getAll('exclude[]')).toEqual(['watching']);
        expect(filtered.request.params.get('sortBy')).toBe('tagCount');
        filtered.flush(empty);
        const reopened = await open();
        reopened.querySelector<HTMLButtonElement>('.filter-actions button')!.click();
        await settle();
        reopened.querySelector<HTMLButtonElement>('button[aria-label="Filter schließen"]')!.click();
        await settle();
        expect(host.querySelectorAll('.filter-chip')).toHaveLength(4);
        expect(document.querySelector('.tracklist-filter-dialog')).toBeNull();
    });

    it('rechecks the server result when a card loses its last tag under an active tag filter', async () => {
        const harness = await RouterTestingHarness.create();
        const overview = await harness.navigateByUrl('/tracklists?features=tags', TracklistOverviewComponent);
        request(1).flush({ items: [row], total: 2, filtered: 1 });
        overview.updateTags(createTracklistResponse({ id: 1, tags: [] }));
        const refreshed = request(1);
        expect(refreshed.request.params.getAll('features[]')).toEqual(['tags']);
        refreshed.flush({ items: [], total: 2, filtered: 0 });
        harness.detectChanges();
        expect(harness.routeNativeElement!.textContent).toContain('Keine Treffer');
    });
});
