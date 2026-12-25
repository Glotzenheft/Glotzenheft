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
import { provideLocationMocks } from '@angular/common/testing';
import { HttpHeaders, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideOptimus } from '@openng/optimus-ui/config';
import { page } from 'vitest/browser';
import { glassPreset } from '../../../../core/layout/glass-preset';
import { MessageService } from '@openng/optimus-ui/api';
import { filter, firstValueFrom, of } from 'rxjs';
import { IT_USER_REPOSITORY } from '../../../../core/interfaces/user.repository';
import { UC_GetHeader } from '../../../../core/use-cases/media/get-header.use-case';
import { MediaType } from '../../media/models/enums/media-type.enum';
import { TracklistResponseDto } from '../../tracklists/tracklist/models/response/tracklist-response.dto';
import { TracklistFormDialogService } from '../../tracklists/tracklist/services/tracklist-form-dialog.service';
import { ACTIVITIES_ROUTES } from '../activities.routes';
import { TracklistActivityStateService } from '../tracklist-activity/services/tracklist-activity-state.service';
import { WatchActivityService } from '../watch-activity/services/watch-activity.service';

describe('Activities page routing', () => {
    const base = '/tmdb/activities';
    let http: HttpTestingController;
    let router: Router;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                provideRouter([{ path: 'tmdb/activities', children: ACTIVITIES_ROUTES }], withComponentInputBinding()),
                provideLocationMocks(),
                provideOptimus({ theme: { preset: glassPreset } }),
                provideHttpClient(),
                provideHttpClientTesting(),
                MessageService,
                { provide: IT_USER_REPOSITORY, useValue: {} },
                { provide: UC_GetHeader, useValue: { execute: () => new HttpHeaders() } },
            ],
        });
        http = TestBed.inject(HttpTestingController);
        router = TestBed.inject(Router);
    });

    afterEach(() => http.verify());

    function activeTab(harness: RouterTestingHarness) {
        return harness.routeNativeElement!.querySelector('p-tab[aria-selected="true"]')?.textContent?.trim();
    }

    function respond(event: string | null, total: number) {
        const request = http.expectOne(req => req.url === '/api/activities/tracklists');
        expect(request.request.params.get('event_type')).toBe(event);
        request.flush({ total_results: total, total_pages: total ? 1 : 0, page: 1, results: [], days: [] });
    }

    it('opens the global watch table by default, ignoring detail-only input names in the URL', async () => {
        const harness = await RouterTestingHarness.create(base + '?tagId=7&media=tv');
        expect(router.url.split('?')[0]).toBe(base + '/watched');
        expect(activeTab(harness)).toBe('Geschaut');
        const request = http.expectOne(req => req.url === '/api/activities/watch');
        request.flush({ results: [], days: [], page: 1, total_pages: 0, total_results: 0 });
        harness.detectChanges();
        expect(harness.routeNativeElement!.querySelector('.activity-media-filter')).toBeTruthy();
        expect(harness.routeNativeElement!.querySelectorAll('p-tab')).toHaveLength(4);
    });

    for (const [event, label] of [['started', 'Gestartet'], ['completed', 'Abgeschlossen']]) {
        it('redirects old ' + event + ' bookmarks and keeps other URL parameters', async () => {
            const harness = await RouterTestingHarness.create(base + '/' + event + '?search=Dark#liste');
            const url = router.parseUrl(router.url);
            expect(router.url.split('?')[0]).toBe(base + '/tracklists');
            expect(url.queryParams).toEqual({ eventType: event, search: 'Dark' });
            expect(url.fragment).toBe('liste');
            expect(activeTab(harness)).toBe('Tracklisten');
            respond(event, 1);
            await harness.fixture.whenStable();
            harness.detectChanges();
            await vi.waitFor(() => {
                harness.detectChanges();
                expect(harness.routeNativeElement!.querySelector('.event-select .p-select-label')?.textContent).toContain(label);
            });
            expect(harness.routeNativeElement!.textContent).toContain('1 Aktivität');
        });
    }

    it('updates the count and restores the event filter on browser back', async () => {
        const harness = await RouterTestingHarness.create(base + '/tracklists?search=Dark');
        router.initialNavigation();
        respond(null, 5);
        await harness.fixture.whenStable();
        const select = async (label: string) => {
            harness.routeNativeElement!.querySelector<HTMLElement>('.event-select .p-select-dropdown')!.click();
            harness.detectChanges();
            await harness.fixture.whenStable();
            const button = Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'))
                .find(item => item.textContent?.trim() === label)!;
            const navigation = firstValueFrom(router.events.pipe(filter(event => event instanceof NavigationEnd)));
            button.click();
            await navigation;
            harness.detectChanges();
        };
        await select('Abgebrochen');
        expect(router.parseUrl(router.url).queryParams).toEqual({ search: 'Dark', eventType: 'dropped' });
        respond('dropped', 2);
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(harness.routeNativeElement!.textContent).toContain('2 Aktivitäten');
        await select('Alle');
        expect(router.parseUrl(router.url).queryParams).toEqual({ search: 'Dark' });
        http.expectNone(req => req.url === '/api/activities/tracklists');
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(harness.routeNativeElement!.textContent).toContain('5 Aktivitäten');
        const navigation = firstValueFrom(router.events.pipe(filter(event => event instanceof NavigationEnd)));
        TestBed.inject(Location).back();
        await navigation;
        harness.detectChanges();
        http.expectNone(req => req.url === '/api/activities/tracklists');
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(harness.routeNativeElement!.textContent).toContain('2 Aktivitäten');
        expect(activeTab(harness)).toBe('Tracklisten');
    });

    it.each([375, 1440])('uses visible theme separators for watched rows at %i px', async width => {
        await page.viewport(width, 800);
        const harness = await RouterTestingHarness.create(base + '/watched');
        http.expectOne(req => req.url === '/api/activities/watch').flush({
            page: 1, total_pages: 1, total_results: 1,
            results: [{ date: '2026-03-30 11:00:00', tracklistName: 'Favoriten', tracklistID: 7,
                type: 'movie', mediaID: 12, runtime: 90, episodeNumber: null }],
            days: [{ day: '2026-03-30', count: 1, minutes: 90 }],
        });
        await harness.fixture.whenStable();
        harness.detectChanges();
        const group = harness.routeNativeElement!.querySelector<HTMLElement>('.day-group.glass-bubble')!;
        const row = group.querySelector<HTMLElement>('.activity-row')!;
        const root = document.documentElement;
        const wasDark = root.classList.contains('app-dark');
        try {
            for (const dark of [false, true]) {
                root.classList.toggle('app-dark', dark);
                const style = getComputedStyle(row);
                expect(style.borderTopWidth).toBe('1px');
                expect(style.borderTopColor).toBe(getComputedStyle(group).borderTopColor);
                expect(style.borderTopColor).toBe(dark ? 'rgba(225, 255, 250, 0.25)' : 'rgba(5, 50, 50, 0.38)');
            }
        } finally {
            root.classList.toggle('app-dark', wasDark);
        }
    });

    it('edits by tracklist ID and only refreshes cached tabs after a change', async () => {
        const harness = await RouterTestingHarness.create(base + '/watched');
        const forms = harness.routeDebugElement!.injector.get(TracklistFormDialogService);
        const tracklist = { id: 7 } as TracklistResponseDto;
        const open = vi.spyOn(forms, 'open')
            .mockReturnValueOnce(of(undefined))
            .mockReturnValueOnce(of({ action: 'saved', tracklist }))
            .mockReturnValueOnce(of({ action: 'deleted', tracklistId: 7 }));
        const entry = { date: '2026-03-30 11:00:00', tracklistName: 'Favoriten', isRewatching: true };
        const watch = {
            page: 1, total_pages: 1, total_results: 1,
            results: [{ ...entry, tracklistID: 7, type: 'movie', mediaID: 12, runtime: 90, episodeNumber: null }],
            days: [{ day: '2026-03-30', count: 1, minutes: 90 }],
        };
        const edit = async () => {
            await harness.fixture.whenStable();
            harness.detectChanges();
            const button = harness.routeNativeElement!.querySelector<HTMLButtonElement>('.tracklist button')!;
            expect(button.textContent?.trim()).toBe('Favoriten');
            expect(button.firstChild?.textContent?.trim()).toBe('Favoriten');
            expect(button.querySelector('.pi-replay + .pi-pencil')).toBeTruthy();
            button.click();
            button.click();
            http.expectOne('/api/tracklists/7').flush(tracklist);
            expect(open).toHaveBeenLastCalledWith({ mode: 'edit', tracklist });
            harness.detectChanges();
        };
        http.expectOne(req => req.url === '/api/activities/watch').flush(watch);
        await harness.navigateByUrl(base + '/tracklists?eventType=completed');
        http.expectOne(req => req.url === '/api/activities/tracklists').flush({
            page: 1, total_pages: 1, total_results: 1,
            results: [{ ...entry, tracklistId: 7, eventType: 'completed', mediaId: 12, mediaType: 'movie' }],
            days: [{ day: '2026-03-30', completed: 1 }],
        });
        await edit();
        http.expectNone(() => true);
        await edit();
        respond('completed', 0);
        http.expectNone(() => true);
        await harness.navigateByUrl(base + '/watched');
        http.expectOne(req => req.url === '/api/activities/watch').flush(watch);
        await edit();
        http.expectOne(req => req.url === '/api/activities/watch').flush({ ...watch, results: [], days: [], total_results: 0 });
        await harness.navigateByUrl(base + '/tracklists?eventType=completed');
        respond('completed', 0);
    });

    it('reuses both tabs and restores tracklist filters and view on return', async () => {
        const url = base + '/tracklists?eventType=completed&mediaType=tv&rewatch=false&from=2026-03-29&to=2026-03-30';
        const harness = await RouterTestingHarness.create(url);
        const first = http.expectOne(req => req.url === '/api/activities/tracklists');
        expect(first.request.params.get('event_type')).toBe('completed');
        expect(first.request.params.get('media_type')).toBe('tv');
        expect(first.request.params.get('is_rewatching')).toBe('false');
        expect(first.request.params.get('date_from')).toBe('2026-03-29');
        expect(first.request.params.get('date_to')).toBe('2026-03-30');
        harness.routeDebugElement!.injector.get(TracklistActivityStateService).view.set('days');
        first.flush({
            results: [{ date: '2026-03-30 10:00:00', eventType: 'completed', tracklistId: 7 }],
            days: [{ day: '2026-03-30', started: 0, completed: 8, dropped: 0 }],
            page: 1, total_pages: 1, total_results: 8,
        });
        await harness.fixture.whenStable();
        const clickTab = async (index: number) => {
            const navigation = firstValueFrom(router.events.pipe(filter(event => event instanceof NavigationEnd)));
            harness.routeNativeElement!.querySelectorAll<HTMLElement>('p-tab')[index].click();
            await navigation;
            harness.detectChanges();
        };
        await clickTab(0);
        const watch = http.expectOne(req => req.url === '/api/activities/watch');
        watch.flush({ results: [], days: [], page: 1, total_pages: 0, total_results: 0 });
        await clickTab(1);
        http.expectNone(() => true);
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(router.url).toBe(url);
        expect(harness.routeNativeElement!.textContent).toContain('8 Aktivitäten');
        expect(harness.routeNativeElement!.querySelector('.days-only .day-total b')?.textContent).toBe('8');
        expect(harness.routeNativeElement!.querySelector('.activity')).toBeNull();
        await clickTab(0);
        http.expectNone(() => true);
        expect(harness.routeNativeElement!.textContent).toContain('Keine Aktivitäten gefunden');
    });

    for (const width of [320, 390, 768, 1024, 1280, 1552]) {
        it('fits the watch toolbar at ' + width + 'px', async () => {
            await page.viewport(width, 800);
            const harness = await RouterTestingHarness.create(base + '/watched');
            http.expectOne(req => req.url === '/api/activities/watch').flush({
                results: [], days: [], page: 1, total_pages: 10, total_results: 500,
            });
            await harness.fixture.whenStable();
            const toolbar = harness.routeNativeElement!.querySelector<HTMLElement>('.activity-toolbar')!;
            expect(toolbar.scrollWidth).toBeLessThanOrEqual(toolbar.clientWidth + 1);
            toolbar.querySelector<HTMLButtonElement>('.search-opener')!.click();
            harness.detectChanges();
            if (width >= 768) {
                const search = toolbar.querySelector('app-activity-search')!.getBoundingClientRect();
                const media = toolbar.querySelector('.activity-media-filter')!.getBoundingClientRect();
                expect(media.left - search.right).toBeGreaterThanOrEqual(0);
                expect(media.left - search.right).toBeLessThan(10);
                expect(Math.abs(media.top - search.top)).toBeLessThan(1);
            }
            if (width >= 1024) {
                const bar = toolbar.getBoundingClientRect();
                const pager = toolbar.querySelector('.p-paginator')!.getBoundingClientRect();
                expect(Math.abs(pager.left + pager.width / 2 - bar.left - bar.width / 2)).toBeLessThan(2);
                const count = toolbar.querySelector('.activity-count')!.getBoundingClientRect();
                expect(count.right).toBeLessThan(toolbar.querySelector('.activity-view-select')!.getBoundingClientRect().left);
            }
            const sort = toolbar.querySelector('.sort-toggle')!.getBoundingClientRect();
            const selects = toolbar.querySelectorAll('.p-paginator .p-select');
            expect(selects).toHaveLength(2);
            for (const select of selects) {
                const rect = select.getBoundingClientRect();
                expect(rect.height).toBe(sort.height);
                if (width >= 1024) expect(Math.abs(rect.top - sort.top)).toBeLessThan(1);
            }
            expect(toolbar.scrollWidth).toBeLessThanOrEqual(toolbar.clientWidth + 1);
        });
    }

    it('submits watch searches on Enter and restores the cached page and focus on Escape', async () => {
        const harness = await RouterTestingHarness.create(base + '/watched');
        const empty = { results: [], days: [], page: 1, total_pages: 0, total_results: 0 };
        http.expectOne(req => req.url === '/api/activities/watch').flush(empty);
        await harness.fixture.whenStable();
        const host = harness.routeNativeElement!;
        const opener = host.querySelector<HTMLButtonElement>('.search-opener')!;
        const input = host.querySelector<HTMLInputElement>('input[type=search]')!;
        opener.click();
        expect(document.activeElement).toBe(input);
        input.value = ' Dark ';
        input.dispatchEvent(new Event('input'));
        harness.detectChanges();
        http.expectNone(() => true);
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
        harness.detectChanges();
        http.expectOne(req => req.params.get('search') === 'Dark').flush(empty);
        await harness.fixture.whenStable();
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        harness.detectChanges();
        await harness.fixture.whenStable();
        expect(document.activeElement).toBe(opener);
        expect(input.value).toBe('');
        http.expectNone(() => true);
    });

    it('only requests confirmed searches and reuses results after reversing sort twice', async () => {
        const harness = await RouterTestingHarness.create(base + '/tracklists');
        respond(null, 0);
        await harness.fixture.whenStable();
        const host = harness.routeNativeElement!;
        host.querySelector<HTMLButtonElement>('.search-opener')!.click();
        harness.detectChanges();
        const input = host.querySelector<HTMLInputElement>('input[type=search]')!;
        input.value = ' Dark ';
        input.dispatchEvent(new Event('input'));
        harness.detectChanges();
        http.expectNone(() => true);
        const click = async (selector: string) => {
            const navigation = firstValueFrom(router.events.pipe(filter(event => event instanceof NavigationEnd)));
            host.querySelector<HTMLButtonElement>(selector)!.click();
            await navigation;
            harness.detectChanges();
        };
        await click('.search-submit');
        http.expectOne(req => req.params.get('search') === 'Dark' && req.params.get('sort_order') === 'desc')
            .flush({ page: 1, total_pages: 0, total_results: 0, results: [], days: [] });
        await click('.tools > .sort-toggle');
        http.expectOne(req => req.params.get('search') === 'Dark' && req.params.get('sort_order') === 'asc')
            .flush({ page: 1, total_pages: 0, total_results: 0, results: [], days: [] });
        await click('.tools > .sort-toggle');
        http.expectNone(() => true);
    });

    it('keeps pages and page sizes separate and reuses a previously loaded page', async () => {
        const path = base + '/tracklists';
        const harness = await RouterTestingHarness.create(path);
        respond(null, 120);
        await harness.navigateByUrl(path + '?page=2');
        http.expectOne(req => req.params.get('user_activity_page') === '2')
            .flush({ page: 2, total_pages: 3, total_results: 120, results: [], days: [] });
        await harness.navigateByUrl(path + '?rows=25');
        http.expectOne(req => req.params.get('items_per_page') === '25')
            .flush({ page: 1, total_pages: 5, total_results: 120, results: [], days: [] });
        await harness.navigateByUrl(path + '?page=2');
        http.expectNone(() => true);
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(harness.routeNativeElement!.textContent).toContain('120 Aktivitäten');
    });

    function checkScrollingFilters(host: HTMLElement) {
        const table = host.querySelector<HTMLElement>('[role="table"]')!;
        const header = table.querySelector<HTMLElement>('.sticky-stack')!;
        const filters = table.querySelector<HTMLElement>('.active-filters')!;
        const gap = table.clientWidth > 880
            ? header.getBoundingClientRect().top - filters.getBoundingClientRect().bottom
            : filters.getBoundingClientRect().top - header.getBoundingClientRect().bottom;
        expect(gap).toBeGreaterThanOrEqual(0);
        expect(gap).toBeLessThan(8);
        if (table.clientWidth > 880) {
            expect(filters.getBoundingClientRect().top - table.getBoundingClientRect().top).toBeCloseTo(gap, 0);
        }
        table.style.height = '400px';
        table.style.overflowY = 'auto';
        const body = table.querySelector<HTMLElement>('[role="rowgroup"]')!;
        body.style.minHeight = '1000px';
        table.scrollTop = 500;
        expect(filters.getBoundingClientRect().bottom).toBeLessThan(table.getBoundingClientRect().top);
        expect(header.getBoundingClientRect().top).toBeGreaterThanOrEqual(table.getBoundingClientRect().top);
        table.scrollTop = 0;
    }

    it('removes individual tracklist filters and resets search without changing sort or page size', async () => {
        const path = base + '/tracklists?search=Dark&eventType=completed&mediaType=tv&rewatch=false'
            + '&from=2026-03-29&to=2026-03-30&sort=asc&rows=25&page=2';
        const harness = await RouterTestingHarness.create(path);
        http.expectOne(req => req.params.get('user_activity_page') === '2')
            .flush({ page: 2, total_pages: 2, total_results: 26,
                results: [{ tracklistId: 7, eventType: 'completed', mediaType: 'tv', mediaId: 12, date: '2026-03-30 11:00:00' }],
                days: [{ day: '2026-03-30', completed: 1 }],
            });
        await harness.fixture.whenStable();
        harness.detectChanges();
        const host = harness.routeNativeElement!;
        const chips = () => Array.from(host.querySelectorAll<HTMLButtonElement>('.filter-chip'));
        expect(chips().map(chip => chip.textContent?.trim())).toEqual([
            'Abgeschlossen', 'Serien', 'Erstansicht', 'Von 29.03.2026', 'Bis 30.03.2026',
        ]);
        for (const width of [1280, 320]) {
            await page.viewport(width, 800);
            const row = host.querySelector<HTMLElement>('.active-filters')!;
            expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
            checkScrollingFilters(host);
        }
        const click = async (button: HTMLButtonElement) => {
            const navigation = firstValueFrom(router.events.pipe(filter(event => event instanceof NavigationEnd)));
            button.click();
            await navigation;
            harness.detectChanges();
        };
        await click(chips()[3]);
        expect(router.parseUrl(router.url).queryParams).toEqual({
            search: 'Dark', eventType: 'completed', mediaType: 'tv', rewatch: 'false',
            to: '2026-03-30', sort: 'asc', rows: '25',
        });
        expect(chips()).toHaveLength(4);
        const request = http.expectOne(req => req.params.get('user_activity_page') === '1');
        expect(request.request.params.has('date_from')).toBe(false);
        expect(request.request.params.get('date_to')).toBe('2026-03-30');
        request.flush({ page: 1, total_pages: 0, total_results: 0, results: [], days: [] });
        await click(chips()[0]);
        respond(null, 0);
        expect(chips()).toHaveLength(3);
        await click(host.querySelector<HTMLButtonElement>('.reset-filters')!);
        respond(null, 0);
        expect(router.parseUrl(router.url).queryParams).toEqual({ sort: 'asc', rows: '25' });
        expect(host.querySelector('.active-filters')).toBeNull();
        expect(host.querySelector('app-activity-search.open')).toBeNull();
    });

    it('removes the watch media filter and restores the cached results', async () => {
        const harness = await RouterTestingHarness.create(base + '/watched');
        const empty = { results: [], days: [], page: 1, total_pages: 0, total_results: 0 };
        http.expectOne(req => req.url === '/api/activities/watch').flush(empty);
        await harness.fixture.whenStable();
        const host = harness.routeNativeElement!;
        host.querySelector<HTMLElement>('.activity-media-filter .p-select-dropdown')!.click();
        harness.detectChanges();
        await harness.fixture.whenStable();
        Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'))
            .find(option => option.textContent?.trim() === 'Filme')!.click();
        harness.detectChanges();
        http.expectOne(req => req.params.get('media_type') === 'movie').flush({
            page: 1, total_pages: 1, total_results: 1,
            results: [{ date: '2026-03-30 11:00:00', type: 'movie', mediaID: 12, runtime: 90, episodeNumber: null }],
            days: [{ day: '2026-03-30', count: 1, minutes: 90 }],
        });
        await harness.fixture.whenStable();
        harness.detectChanges();
        const chip = host.querySelector<HTMLButtonElement>('.filter-chip')!;
        expect(chip.textContent?.trim()).toBe('Filme');
        checkScrollingFilters(host);
        chip.click();
        harness.detectChanges();
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(host.querySelector('.active-filters')).toBeNull();
        http.expectNone(() => true);
    });

    it('resets the dialog filters without dropping the event type or search', async () => {
        const harness = await RouterTestingHarness.create(base + '/tracklists?eventType=started&search=Dark&mediaType=tv');
        respond('started', 0);
        await harness.fixture.whenStable();
        harness.routeNativeElement!.querySelector<HTMLButtonElement>('.options-toggle')!.click();
        harness.detectChanges();
        await harness.fixture.whenStable();
        const footer = document.querySelector<HTMLElement>('.p-dialog .glass-form-footer')!;
        expect(getComputedStyle(footer).position).toBe('sticky');
        expect(footer.querySelector('.footer-primary')?.textContent).toContain('Anwenden');
        const reset = footer.querySelector<HTMLButtonElement>('button.action-tile:not(.footer-primary)')!;
        expect(reset.textContent).toContain('Zurücksetzen');
        for (const [width, height] of [[900, 360], [320, 720]]) {
            await page.viewport(width, height);
            const content = footer.closest('.p-dialog-content')!;
            expect(content.scrollWidth).toBeLessThanOrEqual(content.clientWidth + 1);
            expect(footer.scrollWidth).toBeLessThanOrEqual(footer.clientWidth + 1);
            expect(footer.getBoundingClientRect().bottom).toBeLessThanOrEqual(content.getBoundingClientRect().bottom + 1);
            content.scrollTop = content.scrollHeight;
            expect(content.querySelector('#activity-to')!.getBoundingClientRect().bottom)
                .toBeLessThanOrEqual(footer.getBoundingClientRect().top);
        }
        const navigation = firstValueFrom(router.events.pipe(filter(event => event instanceof NavigationEnd)));
        reset.click();
        await navigation;
        harness.detectChanges();
        expect(router.parseUrl(router.url).queryParams).toEqual({ eventType: 'started', search: 'Dark' });
        respond('started', 0);
    });

    it('switches between both archives and tracklist activities', async () => {
        const harness = await RouterTestingHarness.create(base + '/archive');
        http.expectOne('/api/archive/episodes').flush([]);
        expect(activeTab(harness)).toBe('Episodenarchiv');
        await harness.navigateByUrl(base + '/season-archive');
        http.expectOne('/api/archive/seasons').flush([]);
        expect(activeTab(harness)).toBe('Staffelarchiv');
        const navigation = firstValueFrom(router.events.pipe(filter(event => event instanceof NavigationEnd)));
        const tabs = harness.routeNativeElement!.querySelectorAll<HTMLElement>('p-tab');
        tabs[1].click();
        await navigation;
        harness.detectChanges();
        expect(activeTab(harness)).toBe('Tracklisten');
        respond(null, 0);
    });

    it('falls back to all events for unknown filters and retries a failed request', async () => {
        const harness = await RouterTestingHarness.create(base + '/tracklists?eventType=unknown');
        const request = http.expectOne(req => req.url === '/api/activities/tracklists');
        expect(request.request.params.has('event_type')).toBe(false);
        request.flush(null, { status: 500, statusText: 'Server error' });
        await harness.fixture.whenStable();
        harness.detectChanges();
        const host = harness.routeNativeElement!;
        expect(host.querySelector('[role="alert"]')).toBeTruthy();
        host.querySelector<HTMLButtonElement>('[role="alert"] p-button button')!.click();
        harness.detectChanges();
        respond(null, 0);
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(host.querySelector('[role="alert"]')).toBeNull();
        expect(host.textContent).toContain('0 Aktivitäten');
    });

    it('uses the existing watch endpoints for movies, series and tags', () => {
        const service = TestBed.inject(WatchActivityService);
        for (const type of [MediaType.MOVIE, MediaType.TV_SHOW, 'tags'] as const) {
            service.getPage({ user_activity_page: 2, items_per_page: 10 }, { type, id: 7 })!.subscribe();
            const request = http.expectOne(req => req.url === `/api/${type}/7/activities`);
            expect(request.request.params.get('user_activity_page')).toBe('2');
            request.flush({ results: [], days: [], total_results: 0 });
        }
    });
});
