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

import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MediaMetadataComponent } from './media-metadata.component';

describe('MediaMetadataComponent', () => {
    let component: MediaMetadataComponent;
    let fixture: ComponentFixture<MediaMetadataComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [MediaMetadataComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(MediaMetadataComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('inpIsMovie', true);
        fixture.componentRef.setInput('inpFilmData', null);
        fixture.componentRef.setInput('inpSeasonData', null);
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
