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
import { MessageService } from '@openng/optimus-ui/api';
import { filter, firstValueFrom } from 'rxjs';
import { IT_USER_REPOSITORY } from '../../../../core/interfaces/user.repository';
import { UC_GetHeader } from '../../../../core/use-cases/media/get-header.use-case';
import { MediaType } from '../../media/models/enums/media-type.enum';
import { ACTIVITIES_ROUTES } from '../activities.routes';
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
                expect(harness.routeNativeElement!.querySelector('[aria-pressed="true"]')?.textContent).toContain(label);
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
            const button = Array.from(harness.routeNativeElement!.querySelectorAll<HTMLElement>('[aria-pressed]'))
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
        respond(null, 5);
        const navigation = firstValueFrom(router.events.pipe(filter(event => event instanceof NavigationEnd)));
        TestBed.inject(Location).back();
        await navigation;
        harness.detectChanges();
        respond('dropped', 2);
        expect(activeTab(harness)).toBe('Tracklisten');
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
        host.querySelector<HTMLButtonElement>('p-button button')!.click();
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
