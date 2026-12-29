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

import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideOptimus } from '@openng/optimus-ui/config';
import { of } from 'rxjs';
import { glassPreset } from '../../../core/layout/glass-preset';
import { TRACKLIST_TAG_URLS } from '../../../core/constants/urls.constants';
import { TMDB_ROUTES } from '../tmdb.routes';
import { TracklistTagService } from './tracklist-tag/services/tracklist-tag.service';
import { TracklistTagType } from './tracklist-tag/models/tracklist-tag-type.enum';

describe('Tags navigation', () => {
    it('opens templates directly and switches between the two tabs', async () => {
        const tagsByType = Object.fromEntries(Object.values(TracklistTagType).map(type => [type, []]));
        TestBed.configureTestingModule({
            providers: [
                provideRouter([{ path: 'tmdb', children: TMDB_ROUTES }], withComponentInputBinding()),
                provideOptimus({ theme: { preset: glassPreset } }),
                { provide: TracklistTagService, useValue: {
                    getTemplates: () => of([]),
                    getTagOverview: () => of({ total: 0, countsByType: {}, tagsByType }),
                } },
            ],
        });
        const harness = await RouterTestingHarness.create('/tmdb/tags/templates');
        const router = TestBed.inject(Router);
        const tabs = harness.routeNativeElement!.querySelectorAll<HTMLElement>('[role=tab]');
        expect(Array.from(tabs, tab => tab.textContent.trim())).toEqual(['Tags', 'Tag-Vorlagen']);
        expect(tabs[1].getAttribute('aria-selected')).toBe('true');
        expect(harness.routeNativeElement!.querySelector('app-tag-templates')).toBeTruthy();
        tabs[0].click();
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(router.url).toBe('/tmdb/tags');
        expect(tabs[0].getAttribute('aria-selected')).toBe('true');
        tabs[1].click();
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(router.url).toBe('/tmdb/tags/templates');
        expect(tabs[1].getAttribute('aria-selected')).toBe('true');
        expect(TRACKLIST_TAG_URLS.detailTracklist(12)).toBe('tmdb/tags/12/tracklists');
    });
});
