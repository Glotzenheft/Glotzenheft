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
import { NavigationEnd, provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { filter, firstValueFrom } from 'rxjs';
import { provideOptimus } from '@openng/optimus-ui/config';
import { page } from 'vitest/browser';
import { glassPreset } from '../../../../core/layout/glass-preset';
import { MediaType } from '../../media/models/enums/media-type.enum';
import { TracklistStatusEnum } from '../../tracklists/tracklist/models/enums/tracklist-status.enum';
import { TracklistActivity } from './models/tracklist-activity';
import { TracklistViewPreferences } from '../../tracklists/components/tracklist-view-preferences';
import { TracklistActivityComponent } from './tracklist-activity.component';

describe('Tracklist activities', () => {
    const entry: TracklistActivity = {
        eventType: 'completed', date: '2026-03-30 00:01:00',
        startDate: '2026-03-29 00:01:00', finishDate: '2026-03-30 00:01:00',
        tracklistId: 7, tracklistName: 'Staffel 1', status: TracklistStatusEnum.COMPLETED,
        rating: 9, isRewatching: true, mediaId: 36, mediaTitle: 'Dark', mediaType: MediaType.TV_SHOW,
        customPosterPath: null, seasonPosterPath: null, mediaPosterPath: null,
    };
    let http: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                provideRouter([{ path: 'tracklists', component: TracklistActivityComponent }], withComponentInputBinding()),
                provideOptimus({ theme: { preset: glassPreset } }),
                provideHttpClient(),
                provideHttpClientTesting(),
            ],
        });
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    async function render(harness: RouterTestingHarness, results: TracklistActivity[], current = 1, total = results.length) {
        const request = http.expectOne(req => req.url === '/api/activities/tracklists');
        expect(request.request.params.get('user_activity_page')).toBe(String(current));
        expect(request.request.params.get('items_per_page')).toBe('50');
        request.flush({ results, days: [], page: current, total_results: total, total_pages: Math.ceil(total / 50) });
        await harness.fixture.whenStable();
        harness.detectChanges();
        return harness.routeNativeElement!;
    }

    it('keeps events of the same tracklist separate and links to the correct medium', async () => {
        const harness = await RouterTestingHarness.create('/tracklists');
        const host = await render(harness, [
            entry,
            { ...entry, date: entry.startDate!, eventType: 'started' },
            { ...entry, tracklistId: 8, mediaId: 37, mediaType: MediaType.MOVIE, eventType: 'dropped',
                rating: null, isRewatching: false },
        ]);
        const rows = host.querySelectorAll('.activity');
        expect(rows).toHaveLength(3);
        expect(Array.from(rows, row => row.querySelector('.badge')!.textContent!.trim()))
            .toEqual(['Abgeschlossen', 'Gestartet', 'Abgebrochen']);
        expect(rows[0].querySelector('a')?.getAttribute('href')).toBe('/tmdb/media/tv/36');
        expect(rows[2].querySelector('a')?.getAttribute('href')).toBe('/tmdb/media/movie/37');
        expect(rows[0].textContent).toContain('30.03.2026');
        expect(rows[0].textContent).toContain('00:01 Uhr');
        expect(rows[0].textContent).toContain('Rewatch');
        expect(rows[0].querySelector('.rating')?.textContent).toContain('9');
        expect(rows[2].querySelector('.rating')?.textContent).toContain('–');
        expect(rows[2].querySelector('.rewatch')).toBeNull();
        expect(host.querySelectorAll('.placeholder')).toHaveLength(3);
    });

    it('shows current status for starts and calendar days for outcomes across daylight saving', async () => {
        const harness = await RouterTestingHarness.create('/tracklists?eventType=started');
        const host = await render(harness, [{ ...entry, eventType: 'started', date: entry.startDate! }]);
        expect(host.querySelector('.event')?.textContent).toContain('Abgeschlossen');
        await harness.navigateByUrl('/tracklists?eventType=completed');
        await render(harness, [
            entry,
            { ...entry, tracklistId: 8, startDate: entry.finishDate },
            { ...entry, tracklistId: 9, startDate: null },
        ]);
        const cells = host.querySelectorAll('.event');
        expect(cells[0].textContent).toContain('1 Tag');
        expect(cells[1].textContent).toContain('Am selben Tag');
        expect(cells[2].textContent).toContain('–');
    });

    it('paginates and resets to page one when the filter changes', async () => {
        const harness = await RouterTestingHarness.create('/tracklists');
        const host = await render(harness, [entry], 1, 51);
        const router = TestBed.inject(Router);
        const navigation = firstValueFrom(router.events.pipe(filter(event => event instanceof NavigationEnd)));
        host.querySelector<HTMLButtonElement>('.p-paginator-next')!.click();
        await navigation;
        expect(router.url).toBe('/tracklists?page=2');
        harness.detectChanges();
        await render(harness, [{ ...entry, mediaTitle: 'Seite zwei' }], 2, 51);
        expect(host.textContent).toContain('Seite zwei');
        await harness.navigateByUrl('/tracklists?eventType=dropped');
        await render(harness, []);
        expect(host.textContent).toContain('Keine Tracklistenaktivitäten gefunden.');
    });

    it('changes the preferred poster without reloading the results', async () => {
        const harness = await RouterTestingHarness.create('/tracklists');
        const host = await render(harness, [entry]);
        const preferences = harness.routeDebugElement!.injector.get(TracklistViewPreferences);
        host.querySelector<HTMLButtonElement>('.view-toggle')!.click();
        harness.detectChanges();
        await harness.fixture.whenStable();
        const buttons = document.querySelectorAll<HTMLElement>('.poster-tile p-togglebutton');
        buttons[1].click();
        harness.detectChanges();
        expect(preferences.view().poster).toBe('media');
        buttons[0].click();
        harness.detectChanges();
        expect(preferences.view().poster).toBe('season');
        http.expectNone(() => true);
    });

    for (const width of [320, 390, 768, 900, 1024, 1280, 1552]) {
        it('fits the table and toolbar at ' + width + 'px', async () => {
            await page.viewport(width, 800);
            const harness = await RouterTestingHarness.create('/tracklists?eventType=completed');
            const host = await render(harness, [
                entry,
                { ...entry, eventType: 'started', mediaTitle: 'EinSehrLangerTitelOhneLeerzeichen'.repeat(3) },
                { ...entry, tracklistId: 8, eventType: 'dropped', tracklistName: 'Staffel 2' },
            ]);
            await vi.waitFor(() => {
                harness.detectChanges();
                expect(host.querySelector('.event-select')?.textContent).toContain('Abgeschlossen');
            });
            if (width >= 768) {
                const toolbar = host.querySelector('.activity-toolbar')!.getBoundingClientRect();
                const pager = host.querySelector('.p-paginator')!.getBoundingClientRect();
                const sort = host.querySelector('.sort-toggle')!.getBoundingClientRect();
                expect(Math.abs(pager.left + pager.width / 2 - toolbar.left - toolbar.width / 2)).toBeLessThan(2);
                expect(toolbar.right - sort.right).toBeLessThan(20);
                if (width > 1024) {
                    const count = host.querySelector('.tools [role="status"]')!.getBoundingClientRect();
                    expect(count.left - pager.right).toBeGreaterThanOrEqual(0);
                    expect(count.left - pager.right).toBeLessThan(10);
                }
            }
            host.querySelector<HTMLButtonElement>('.search-opener')!.click();
            harness.detectChanges();
            const sort = host.querySelector('.sort-toggle')!.getBoundingClientRect();
            const controls = host.querySelectorAll('.search-field, .event-select, .p-paginator .p-select, .view-toggle, .filter-toggle');
            expect(controls).toHaveLength(6);
            for (const control of controls) {
                const rect = control.getBoundingClientRect();
                expect(rect.height).toBe(sort.height);
                if (width >= 900) expect(Math.abs(rect.top - sort.top)).toBeLessThan(1);
            }
            for (const element of host.querySelectorAll('.activity, .activity-toolbar, .sticky-stack, .header, .p-paginator')) {
                if (element.clientWidth > 1) expect(element.scrollWidth).toBeLessThanOrEqual(element.clientWidth + 1);
                if (element.matches('.p-paginator')) expect(element.clientHeight).toBeLessThan(60);
            }
        });
    }
});
