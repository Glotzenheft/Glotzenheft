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
import { page, userEvent } from 'vitest/browser';
import { glassPreset } from '../../../../core/layout/glass-preset';
import { MediaType } from '../../media/models/enums/media-type.enum';
import { TracklistStatusEnum } from '../../tracklists/tracklist/models/enums/tracklist-status.enum';
import { TracklistActivity } from './models/tracklist-activity';
import { TracklistViewPreferences } from '../../tracklists/components/tracklist-view-preferences';
import { TracklistActivityStateService } from './services/tracklist-activity-state.service';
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
                TracklistActivityStateService,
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
        expect(rows[0].textContent).not.toContain('Rewatch');
        expect(rows[0].querySelector('.tracklist .pi-replay')?.getAttribute('aria-label')).toBe('Rewatch');
        expect(rows[0].querySelector('.event + .rating + .media')).toBeTruthy();
        expect(host.querySelector('.header .rating')?.nextElementSibling?.textContent).toBe('Film/Serie');
        expect(rows[0].querySelector('.rating')?.textContent).toContain('9');
        expect(rows[2].querySelector('.rating')?.textContent).toContain('–');
        expect(rows[2].querySelector('.pi-replay')).toBeNull();
        expect(host.querySelectorAll('.placeholder')).toHaveLength(3);
    });

    it('shows each current status as a colored badge in the started view', async () => {
        await page.viewport(1280, 1100);
        const harness = await RouterTestingHarness.create('/tracklists?eventType=started');
        const statuses = Object.values(TracklistStatusEnum);
        const host = await render(harness, statuses.map((status, index) => ({
            ...entry, tracklistId: index + 1, eventType: 'started', status,
        })));
        const badges = host.querySelectorAll<HTMLElement>('.event .badge');
        expect(badges).toHaveLength(statuses.length);
        for (const [index, badge] of Array.from(badges).entries()) {
            expect(badge.dataset['status']).toBe(statuses[index]);
            expect(badge.querySelector('i.pi')?.classList.length).toBeGreaterThan(1);
            expect(getComputedStyle(badge).color).not.toBe(getComputedStyle(badge.parentElement!).color);
        }
        expect(getComputedStyle(host.querySelector('.activity .tracklist')!).fontWeight).toBe('700');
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

    it('uses full daily counts in page order and switches views without another request', async () => {
        const harness = await RouterTestingHarness.create('/tracklists?page=2');
        const host = harness.routeNativeElement!;
        http.expectOne(req => req.params.get('user_activity_page') === '2').flush({
            results: [entry, { ...entry, tracklistId: 8, eventType: 'dropped' },
                { ...entry, date: entry.startDate, eventType: 'started' }],
            days: [
                { day: '2026-03-29', started: 1, completed: 0, dropped: 0 },
                { day: '2026-03-30', started: 3, completed: 6, dropped: 2 },
            ],
            page: 2, total_results: 53, total_pages: 2,
        });
        await harness.fixture.whenStable();
        harness.detectChanges();
        await vi.waitFor(() => {
            harness.detectChanges();
            expect(host.querySelector('.p-paginator')?.textContent).toContain('2 / 2');
        });
        const groups = host.querySelectorAll('.day-group');
        expect(groups).toHaveLength(2);
        expect(groups[0].querySelectorAll('.activity')).toHaveLength(2);
        expect(groups[0].querySelector('time')?.textContent).toContain('30.03.2026');
        expect(groups[1].querySelector('time')?.textContent).toContain('29.03.2026');
        expect(Array.from(groups[0].querySelectorAll('.day-total b'), el => el.textContent)).toEqual(['3', '6', '2']);

        host.querySelector<HTMLButtonElement>('.options-toggle')!.click();
        harness.detectChanges();
        await harness.fixture.whenStable();
        const select = async (label: string) => {
            document.querySelector<HTMLElement>('.view-select .p-select-dropdown')!.click();
            harness.detectChanges();
            await harness.fixture.whenStable();
            const option = Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'))
                .find(item => item.textContent?.trim() === label)!;
            option.click();
            harness.detectChanges();
            await harness.fixture.whenStable();
        };
        await vi.waitFor(() => {
            harness.detectChanges();
            expect(document.querySelector('.view-select .p-select-label')?.textContent).toContain('Aktivität und Tagestrenner');
        });
        await select('Nur Aktivität');
        expect(host.querySelectorAll('.activity')).toHaveLength(3);
        expect(host.querySelector('.day-row')).toBeNull();
        await select('Nur Tagestrenner');
        expect(host.querySelectorAll('.day-group')).toHaveLength(2);
        expect(host.querySelector('.activity')).toBeNull();
        expect(host.querySelectorAll('[role="columnheader"]')).toHaveLength(4);
        expect(host.querySelector('[data-event="completed"] b')?.textContent).toBe('6');
        await select('Aktivität und Tagestrenner');
        expect(host.querySelectorAll('.day-group .activity')).toHaveLength(3);
        expect(TestBed.inject(Router).url).toBe('/tracklists?page=2');
        http.expectNone(() => true);
    });

    it('separates typing dates from opening the calendar and offers today and clear', async () => {
        await page.viewport(390, 844);
        const harness = await RouterTestingHarness.create('/tracklists');
        const host = await render(harness, [entry]);
        host.querySelector<HTMLButtonElement>('.options-toggle')!.click();
        harness.detectChanges();
        await harness.fixture.whenStable();
        harness.detectChanges();
        const field = document.querySelector<HTMLInputElement>('#activity-from')!;
        field.focus();
        field.click();
        harness.detectChanges();
        expect(document.querySelector('.p-datepicker-panel')).toBeNull();
        field.blur();
        const focused = vi.fn();
        field.addEventListener('focus', focused);
        const trigger = document.querySelector<HTMLButtonElement>('.calendar-toggle')!;
        expect(trigger.getBoundingClientRect().left).toBeGreaterThan(field.getBoundingClientRect().right);
        expect(trigger.getBoundingClientRect().height).toBe(field.getBoundingClientRect().height);
        await userEvent.click(trigger);
        await vi.waitFor(() => {
            harness.detectChanges();
            expect(document.querySelector('.p-datepicker-buttonbar')).toBeTruthy();
        });
        expect(focused).not.toHaveBeenCalled();
        const buttons = () => document.querySelectorAll<HTMLButtonElement>('.p-datepicker-buttonbar button');
        expect(Array.from(buttons(), b => b.textContent?.trim())).toEqual(['Heute', 'Löschen']);
        await userEvent.click(buttons()[0]);
        await vi.waitFor(() => {
            harness.detectChanges();
            expect(field.value).toBe(new Intl.DateTimeFormat('de-DE', {day: '2-digit', month: '2-digit', year: 'numeric'}).format(new Date()));
            expect(document.querySelector('.p-datepicker-panel')).toBeNull();
        });
        await userEvent.click(trigger);
        await vi.waitFor(() => {
            harness.detectChanges();
            expect(buttons()).toHaveLength(2);
        });
        await userEvent.click(buttons()[1]);
        harness.detectChanges();
        expect(field.value).toBe('');
        await vi.waitFor(() => {
            harness.detectChanges();
            expect(document.querySelector('.p-datepicker-panel')).toBeNull();
            expect(field.readOnly).toBe(false);
        });
        http.expectNone(() => true);
    });

    it('closes the calendar when switching back to manual entry', async () => {
        const harness = await RouterTestingHarness.create('/tracklists');
        const host = await render(harness, [entry]);
        host.querySelector<HTMLButtonElement>('.options-toggle')!.click();
        harness.detectChanges();
        await harness.fixture.whenStable();
        const field = document.querySelector<HTMLInputElement>('#activity-from')!;
        await userEvent.click(document.querySelector<HTMLButtonElement>('.calendar-toggle')!);
        await vi.waitFor(() => {
            harness.detectChanges();
            expect(field.readOnly).toBe(true);
        });
        await userEvent.click(field);
        await vi.waitFor(() => {
            harness.detectChanges();
            expect(document.querySelector('.p-datepicker-panel')).toBeNull();
            expect(field.readOnly).toBe(false);
        });
        expect(document.activeElement).toBe(field);
        http.expectNone(() => true);
    });

    it('prevents applying an invalid manual date or an inverted range', async () => {
        const harness = await RouterTestingHarness.create('/tracklists?to=2026-03-01');
        const host = await render(harness, [entry]);
        host.querySelector<HTMLButtonElement>('.options-toggle')!.click();
        harness.detectChanges();
        await harness.fixture.whenStable();
        const field = document.querySelector<HTMLInputElement>('#activity-from')!;
        const apply = document.querySelector<HTMLButtonElement>('.tracklist-footer .footer-primary')!;
        // Let the dialog finish its initial focus before typing into the date field.
        await vi.waitFor(() => expect(field.closest('.p-dialog')!.getAnimations()).toHaveLength(0));
        for (const date of ['31.02.2026', '02.03.2026']) {
            await userEvent.clear(field);
            await userEvent.type(field, date);
            harness.detectChanges();
            expect(apply.disabled).toBe(true);
            expect(document.querySelector('.p-dialog [role="alert"]')).toBeTruthy();
        }
        http.expectNone(() => true);
    });

    it('fills both dates from a preset and accepts a manual change before applying', async () => {
        await page.viewport(1100, 820);
        const harness = await RouterTestingHarness.create('/tracklists');
        const host = await render(harness, [entry]);
        host.querySelector<HTMLButtonElement>('.options-toggle')!.click();
        harness.detectChanges();
        await harness.fixture.whenStable();
        harness.detectChanges();
        await userEvent.click(document.querySelector<HTMLElement>('.period .p-select-dropdown')!);
        harness.detectChanges();
        await harness.fixture.whenStable();
        await userEvent.click(Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'))
            .find(option => option.textContent?.trim() === 'Diesen Monat')!);
        await harness.fixture.whenStable();
        harness.detectChanges();
        const field = document.querySelector<HTMLInputElement>('#activity-from')!;
        const end = document.querySelector<HTMLInputElement>('#activity-to')!;
        await vi.waitFor(() => {
            harness.detectChanges();
            expect(field.value).toMatch(/^01[.]/);
            expect(end.value).toBeTruthy();
        });
        await userEvent.click(field);
        await userEvent.clear(field);
        await userEvent.type(field, '15.02.2020');
        await userEvent.tab();
        expect(document.querySelector('.p-datepicker-panel')).toBeNull();
        await harness.fixture.whenStable();
        harness.detectChanges();
        await vi.waitFor(() => {
            harness.detectChanges();
            expect(document.querySelector('.period .p-select-label')?.textContent).toContain('Benutzerdefiniert');
        });
        http.expectNone(() => true);
        const navigation = firstValueFrom(TestBed.inject(Router).events.pipe(filter(event => event instanceof NavigationEnd)));
        document.querySelector<HTMLButtonElement>('.tracklist-footer .footer-primary')!.click();
        await navigation;
        harness.detectChanges();
        http.expectOne(req => req.params.get('date_from') === '2020-02-15' && req.params.has('date_to'))
            .flush({ page: 1, total_pages: 0, total_results: 0, results: [], days: [] });
    });

    it('changes the preferred poster without reloading the results', async () => {
        const harness = await RouterTestingHarness.create('/tracklists');
        const host = await render(harness, [entry]);
        const preferences = harness.routeDebugElement!.injector.get(TracklistViewPreferences);
        host.querySelector<HTMLButtonElement>('.options-toggle')!.click();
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
            const controls = host.querySelectorAll('.search-field, .event-select, .p-paginator .p-select, .options-toggle');
            expect(controls).toHaveLength(5);
            expect(host.querySelector('.options-toggle .pi-cog')).toBeTruthy();
            const label = host.querySelector<HTMLElement>('.options-toggle span')!;
            expect(label.textContent).toBe('Optionen');
            expect(label.offsetWidth > 0).toBe(width >= 900);
            for (const control of controls) {
                const rect = control.getBoundingClientRect();
                expect(rect.height).toBe(sort.height);
                if (width >= 900) expect(Math.abs(rect.top - sort.top)).toBeLessThan(1);
            }
            expect(host.querySelectorAll('.day-total')).toHaveLength(1);
            expect(host.querySelector('.day-total')?.textContent).toContain('Abgeschlossen');
            for (const element of host.querySelectorAll('.day-row, .activity, .activity-toolbar, .sticky-stack, .header, .p-paginator')) {
                if (element.clientWidth > 1) expect(element.scrollWidth).toBeLessThanOrEqual(element.clientWidth + 1);
                if (element.matches('.p-paginator')) expect(element.clientHeight).toBeLessThan(60);
            }
        });
    }
});
