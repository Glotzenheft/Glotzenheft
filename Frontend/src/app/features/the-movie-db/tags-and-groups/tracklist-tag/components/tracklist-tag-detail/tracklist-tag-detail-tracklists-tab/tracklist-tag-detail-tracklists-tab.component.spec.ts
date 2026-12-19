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

import { vi } from 'vitest';
import { page } from 'vitest/browser';
import { provideHttpClient } from '@angular/common/http';
import { IMAGE_LOADER } from '@angular/common';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { TracklistTagDetailStateService } from '../../../services/tracklist-tag-detail-state.service';
import { TracklistTagDetailTracklistsTabComponent } from './tracklist-tag-detail-tracklists-tab.component';

describe('TracklistTagDetailTracklistsTabComponent', () => {
    it('renders 24 cards at a time while searching, filtering and sorting all 412 rows', async () => {
        await page.viewport(1024, 800);
        const tracklists = Array.from({ length: 412 }, (_, index) => ({
            id: index + 1, mediaId: index + 1, mediaType: 'movie',
            tracklistName: 'Film ' + String(index + 1).padStart(3, '0'),
            tracklistRating: index >= 362 ? 9 : 6, tracklistStatus: 'completed',
            tracklistStartDateTime: null,
        }));
        const tagData = signal({ tracklists });
        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(),
                provideRouter([{ path: 'tracklists', component: TracklistTagDetailTracklistsTabComponent }]),
                provideNoopAnimations(),
                { provide: TracklistTagDetailStateService, useValue: {
                    tagData, pendingUnlink: signal(null), savingTracklists: () => false,
                } },
            ],
        });
        const harness = await RouterTestingHarness.create();
        const scroll = harness.fixture.nativeElement as HTMLElement;
        scroll.classList.add('content');
        scroll.style.cssText = 'display:block; height:600px; overflow:auto; padding:0';
        await harness.navigateByUrl('/tracklists');
        const tab = harness.routeNativeElement!;
        const cards = () => tab.querySelectorAll('p-card');
        const more = () => tab.querySelector<HTMLButtonElement>('.load-more');
        const count = () => tab.querySelector('.tracklist-count')!.textContent;
        expect(cards()).toHaveLength(24);
        expect(count()).toContain('412 Tracklisten');
        const first = cards()[0];
        for (const expected of [48, 72]) {
            // Enter the prefetch range while the button is still below the viewport.
            scroll.scrollTop = scroll.scrollHeight - scroll.clientHeight - 300;
            await vi.waitFor(() => {
                harness.detectChanges();
                expect(cards()).toHaveLength(expected);
            });
            expect(cards()[0]).toBe(first);
            // Allow the observer to see the button leave the prefetch range before scrolling again.
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        }
        tagData.set({ tracklists: tracklists.map(row => ({ ...row })) });
        harness.detectChanges();
        expect(cards()).toHaveLength(72);

        await harness.navigateByUrl('/tracklists?sortOrder=desc');
        expect(cards()).toHaveLength(24);
        expect(cards()[0].textContent).toContain('Film 412');
        expect(scroll.scrollTop).toBeLessThan(30);

        await harness.navigateByUrl('/tracklists?search=Film%20412');
        expect(cards()).toHaveLength(1);
        expect(more()).toBeNull();
        expect(count()).toMatch(/1 von\s+412 Tracklisten/);

        await harness.navigateByUrl('/tracklists?rating=9');
        expect(count()).toMatch(/50 von\s+412 Tracklisten/);
        expect(cards()).toHaveLength(24);
        expect(cards()[0].textContent).toContain('Film 363');
        more()!.click();
        harness.detectChanges();
        expect(cards()).toHaveLength(48);
        more()!.click();
        harness.detectChanges();
        expect(cards()).toHaveLength(50);
        expect(more()).toBeNull();
    });

    it('shows the custom season and part without overflowing narrow cards', async () => {
        await page.viewport(320, 850);
        const tracklists = [{
            id: 1, mediaId: 7, mediaType: 'tv', tracklistName: 'Serienmarathon'.repeat(10),
            tracklistSeasonCustomSeasonNumber: 1, mediaSeasonNumber: 5, tracklistSeasonCustomPartNumber: 2,
            tracklistRating: 9, tracklistStatus: 'completed', tracklistStartDateTime: null,
            tracklistSeasonFirstEpisodeNumber: 1, tracklistSeasonLastEpisodeNumber: 10, watchedEpisodes: 8,
        }];
        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(),
                provideRouter([{ path: 'tracklists', component: TracklistTagDetailTracklistsTabComponent }]),
                provideNoopAnimations(),
                { provide: TracklistTagDetailStateService, useValue: { tagData: () => ({ tracklists }), pendingUnlink: signal(null), savingTracklists: () => false } },
            ],
        });
        const harness = await RouterTestingHarness.create('/tracklists');
        const card = harness.routeNativeElement!.querySelector('p-card')!;
        expect(card.textContent).toContain('S1P2');
        expect(card.textContent).toContain('8 / 10');
        expect(card.querySelector('.poster-placeholder')).toBeTruthy();
        expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth);
    });

    it('sorts the cards by the selected criterion and keeps the sort order in the URL', async () => {
        const film = { mediaType: 'movie', mediaPosterPath: 'poster.jpg', tracklistStartDateTime: null };
        const tracklists = [
            { ...film, id: 1, mediaId: 10, tracklistName: 'Alpha', tracklistRating: 9 },
            { ...film, id: 2, mediaId: 20, tracklistName: 'Beta', tracklistRating: 4 },
        ];
        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(),
                provideRouter([{ path: 'tracklists', component: TracklistTagDetailTracklistsTabComponent }]),
                provideNoopAnimations(),
                { provide: TracklistTagDetailStateService, useValue: { tagData: () => ({ tracklists }), pendingUnlink: signal(null), savingTracklists: () => false } },
                { provide: IMAGE_LOADER, useValue: () => '/favicon.ico' },
            ],
        });

        const harness = await RouterTestingHarness.create('/tracklists');
        const router = TestBed.inject(Router);
        const tab = harness.routeNativeElement!;
        const titles = () => Array.from(tab.querySelectorAll('p-card a'), link => link.textContent!.trim());
        expect(titles()).toEqual(['Alpha', 'Beta']);

        tab.querySelector<HTMLElement>('p-select')!.click();
        harness.detectChanges();
        await harness.fixture.whenStable();
        document.querySelector<HTMLElement>('[role="option"][aria-label="Bewertung"]')!.click();
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(titles()).toEqual(['Beta', 'Alpha']);
        expect(router.parseUrl(router.url).queryParams).toEqual({ sortBy: 'tracklistRating' });

        tab.querySelector<HTMLButtonElement>('p-button[title="Sortierreihenfolge ändern"] button')!.click();
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(titles()).toEqual(['Alpha', 'Beta']);
        expect(router.parseUrl(router.url).queryParams).toEqual({ sortBy: 'tracklistRating', sortOrder: 'desc' });
    });
});
