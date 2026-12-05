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

import { provideAppTesting } from '../../../../../testing/app-test-providers';
import { createSeriesEpisode, createTracklistResponse } from '../../../../../app/features/the-movie-db/media/testing/media-detail.fixtures';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CreateTracklistEpisodeFormComponent } from './create-tracklist-episode-form.component';

describe('CreateTracklistEpisodeFormComponent', () => {
    let component: CreateTracklistEpisodeFormComponent;
    let fixture: ComponentFixture<CreateTracklistEpisodeFormComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            providers: provideAppTesting(),
            imports: [CreateTracklistEpisodeFormComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(CreateTracklistEpisodeFormComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('inpTracklist', createTracklistResponse());
        fixture.componentRef.setInput('inpEpisode', createSeriesEpisode());
        fixture.componentRef.setInput('inpSeasonID', 1);
        fixture.componentRef.setInput('inpIsEpisodeEditing', false);
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
