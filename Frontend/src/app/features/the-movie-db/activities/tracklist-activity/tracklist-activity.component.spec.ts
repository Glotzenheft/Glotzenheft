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
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideOptimus } from '@openng/optimus-ui/config';
import { page } from 'vitest/browser';
import { glassPreset } from '../../../../core/layout/glass-preset';
import { MediaType } from '../../media/models/enums/media-type.enum';
import { TracklistStatusEnum } from '../../tracklists/tracklist/models/enums/tracklist-status.enum';
import { TracklistActivity } from './models/tracklist-activity';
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
        host.querySelector<HTMLButtonElement>('.p-paginator-next')!.click();
        harness.detectChanges();
        await render(harness, [{ ...entry, mediaTitle: 'Seite zwei' }], 2, 51);
        expect(host.textContent).toContain('Seite zwei');
        await harness.navigateByUrl('/tracklists?eventType=dropped');
        await render(harness, []);
        expect(host.textContent).toContain('Keine Tracklistenaktivitäten gefunden.');
    });

    for (const width of [320, 768, 900, 1280]) {
        it('fits the table and toolbar at ' + width + 'px', async () => {
            await page.viewport(width, 800);
            const harness = await RouterTestingHarness.create('/tracklists');
            const host = await render(harness, [
                entry,
                { ...entry, eventType: 'started', mediaTitle: 'EinSehrLangerTitelOhneLeerzeichen'.repeat(3) },
                { ...entry, tracklistId: 8, eventType: 'dropped', tracklistName: 'Staffel 2' },
            ]);
            await vi.waitFor(() => {
                harness.detectChanges();
                expect(host.querySelector('[aria-pressed="true"]')).toBeTruthy();
            });
            for (const element of host.querySelectorAll('.activity, .glass-toolbar, .sticky-stack, .header, .p-paginator')) {
                if (element.clientWidth > 1) expect(element.scrollWidth).toBeLessThanOrEqual(element.clientWidth + 1);
                if (element.matches('.p-paginator')) expect(element.clientHeight).toBeLessThan(60);
            }
        });
    }
});
