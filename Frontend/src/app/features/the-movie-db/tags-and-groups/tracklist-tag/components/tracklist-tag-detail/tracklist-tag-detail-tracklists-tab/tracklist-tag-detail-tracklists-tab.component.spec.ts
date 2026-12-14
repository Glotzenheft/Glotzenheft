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

import { page } from 'vitest/browser';
import { IMAGE_LOADER } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { TracklistTagDetailStateService } from '../../../services/tracklist-tag-detail-state.service';
import { TracklistTagDetailTracklistsTabComponent } from './tracklist-tag-detail-tracklists-tab.component';

describe('TracklistTagDetailTracklistsTabComponent', () => {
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
                provideRouter([{ path: 'tracklists', component: TracklistTagDetailTracklistsTabComponent }]),
                provideNoopAnimations(),
                { provide: TracklistTagDetailStateService, useValue: { tagData: () => ({ tracklists }), savingTracklists: () => false } },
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
                provideRouter([{ path: 'tracklists', component: TracklistTagDetailTracklistsTabComponent }]),
                provideNoopAnimations(),
                { provide: TracklistTagDetailStateService, useValue: { tagData: () => ({ tracklists }), savingTracklists: () => false } },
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
