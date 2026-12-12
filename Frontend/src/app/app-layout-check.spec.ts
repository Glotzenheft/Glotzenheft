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
import { of } from 'rxjs';
import { page } from 'vitest/browser';
import { provideAppTesting } from '../testing/app-test-providers';
import { AppComponent } from './app.component';
import { MediaDetailComponent } from './features/the-movie-db/media/components/media-detail/media-detail.component';
import { MediaDetailService } from './features/the-movie-db/media/services/media-detail.service';
import { createMediaDetailResponse } from './features/the-movie-db/media/testing/media-detail.fixtures';

it('shows the media backdrop behind the desktop sidebar and keeps the title beside it', async () => {
    await page.viewport(1440, 900);
    const media = createMediaDetailResponse([], { backdropPath: '/fixture.jpg' });
    await TestBed.configureTestingModule({
        imports: [AppComponent],
        providers: [
            ...provideAppTesting(),
            provideRouter(
                [{ path: 'media/:mediaType/:mediaId', component: MediaDetailComponent }],
                withComponentInputBinding(),
            ),
            { provide: MediaDetailService, useValue: { getMedia: () => of(media) } },
        ],
    }).compileComponents();

    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/media/movie/10');
    fixture.detectChanges();

    const root: HTMLElement = fixture.nativeElement;
    const shell = root.querySelector('.appwrapper')!.getBoundingClientRect();
    const content = root.querySelector<HTMLElement>('.content')!;
    const sidebar = root.querySelector('.rail')!;
    const backdrop = root.querySelector('.media-detail-backdrop')!;
    const title = root.querySelector('.media-detail-header')!;

    expect(getComputedStyle(sidebar).backgroundImage).not.toBe('none');
    expect(getComputedStyle(sidebar).borderLeftStyle).toBe('solid');
    expect(getComputedStyle(backdrop).backgroundImage).toContain('/fixture.jpg');
    expect(backdrop.getBoundingClientRect().left).toBe(shell.left);
    expect(backdrop.getBoundingClientRect().width).toBe(content.clientWidth);
    expect(title.getBoundingClientRect().left).toBeGreaterThan(
        sidebar.getBoundingClientRect().right,
    );
    expect(content.scrollWidth).toBe(content.clientWidth);
});
