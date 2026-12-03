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
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { EpisodeArchiveComponent } from './episode-archive.component';

describe('EpisodeArchiveComponent', () => {
    it('shows the original sighting and removes it only after a successful dismissal', () => {
        TestBed.configureTestingModule({
            imports: [EpisodeArchiveComponent],
            providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
        });
        const fixture = TestBed.createComponent(EpisodeArchiveComponent);
        const http = TestBed.inject(HttpTestingController);
        fixture.detectChanges();
        http.expectOne('/api/archive/episodes').flush([{ id: 7, snapshot: {
            seriesId: 12, seriesName: 'Serie', seasonNumber: 1, episodeNumber: 2, episodeName: 'Der Anfang',
            tracklistName: 'Rewatch', watchDate: '2025-03-10 20:15:12', tracklistVisibility: 'private', visibilityOverride: null,
        } }]);
        fixture.detectChanges();
        const view = fixture.nativeElement as HTMLElement;
        expect(view.textContent).toContain('Rewatch');
        expect(view.textContent).toContain('10.03.2025, 20:15:12');
        expect(view.textContent).toContain('Wie Trackliste (Privat)');
        view.querySelector('button')!.click();
        fixture.detectChanges();
        http.expectNone('/api/archive/episodes/7');
        view.querySelector('button')!.click();
        http.expectOne({ method: 'DELETE', url: '/api/archive/episodes/7' })
            .flush({}, { status: 503, statusText: 'Unavailable' });
        fixture.detectChanges();
        expect(view.textContent).toContain('Der Anfang');
        view.querySelector('button')!.click();
        http.expectOne({ method: 'DELETE', url: '/api/archive/episodes/7' }).flush(null);
        fixture.detectChanges();
        expect(view.textContent).toContain('Du hast keine archivierten Episoden.');
        http.verify();
    });
});
