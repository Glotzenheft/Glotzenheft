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
import { ActivatedRoute, provideRouter } from '@angular/router';
import { ArchiveComponent } from './archive.component';

describe('ArchiveComponent', () => {
    it('shows the original sighting and removes it only after a successful dismissal', () => {
        TestBed.configureTestingModule({
            imports: [ArchiveComponent],
            providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
        });
        const fixture = TestBed.createComponent(ArchiveComponent);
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
    it('shows a planned list with its tags and the dated and undated sightings of a separate list', () => {
        TestBed.configureTestingModule({
            imports: [ArchiveComponent],
            providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
                { provide: ActivatedRoute, useValue: { snapshot: { data: { archiveType: 'seasons' } } } }],
        });
        const fixture = TestBed.createComponent(ArchiveComponent);
        const http = TestBed.inject(HttpTestingController);
        fixture.detectChanges();
        const snapshot = { seriesId: 12, seriesName: 'Serie', seasonNumber: 2, seasonName: 'Staffel 2',
            status: 'plan to watch', visibility: 'private', tags: [{ id: 8, name: 'Anime' }], sightings: [] };
        http.expectOne('/api/archive/seasons').flush([
            { id: 9, snapshot: { ...snapshot, tracklistName: 'Mit Freunden' } },
            { id: 10, snapshot: { ...snapshot, status: 'watching', tracklistName: 'Rewatch', tags: [], sightings: [
                { sightingId: 21, episodeNumber: 1, episodeName: 'Pilot', watchDate: '2025-03-10 20:15:12' },
                { sightingId: 22, episodeNumber: 2, episodeName: 'Wiedersehen', watchDate: null },
            ] } },
        ]);
        fixture.detectChanges();
        const [planned, watching] = fixture.nativeElement.querySelectorAll('article');
        expect(planned.textContent).toContain('Geplant');
        expect(planned.textContent).toContain('Anime');
        expect(planned.textContent).toContain('Keine Sichtungen');
        expect(watching.textContent).toContain('10.03.2025, 20:15:12');
        expect(watching.textContent).toContain('Ohne Schaudatum');
        planned.querySelector('button').click();
        fixture.detectChanges();
        planned.querySelector('button').click();
        http.expectOne({ method: 'DELETE', url: '/api/archive/seasons/9' }).flush(null);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelectorAll('article').length).toBe(1);
        http.verify();
    });
});
