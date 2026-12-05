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

import { provideAppTesting } from '../../../../testing/app-test-providers';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { EpisodeListComponent } from './episode-list.component';

describe('EpisodeListComponent', () => {
    let component: EpisodeListComponent;
    let fixture: ComponentFixture<EpisodeListComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            providers: provideAppTesting(),
            imports: [EpisodeListComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(EpisodeListComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('episodeList', []);
        fixture.componentRef.setInput('inpSelectedTracklist', null);
        fixture.componentRef.setInput('tracklistSelectionForm', null);
        fixture.componentRef.setInput('selectedSeason', null);
        fixture.componentRef.setInput('tracklistsOfSeason', []);
        fixture.componentRef.setInput('inpIsWithTracklist', false);
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
