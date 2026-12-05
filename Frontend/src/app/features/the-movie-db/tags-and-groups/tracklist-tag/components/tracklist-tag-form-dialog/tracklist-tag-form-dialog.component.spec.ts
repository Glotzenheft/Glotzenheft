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
import {
    HttpTestingController,
    provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MessageService } from '@openng/optimus-ui/api';
import {
    DynamicDialogConfig,
    DynamicDialogRef,
} from '@openng/optimus-ui/dynamicdialog';

import { TracklistTagType } from '../../models/tracklist-tag-type.enum';
import { TracklistTagFormDialogComponent } from './tracklist-tag-form-dialog.component';

describe('TracklistTagFormDialogComponent', () => {
    let fixture: ComponentFixture<TracklistTagFormDialogComponent>;
    let http: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [TracklistTagFormDialogComponent],
            providers: [
                provideHttpClient(),
                provideHttpClientTesting(),
                provideNoopAnimations(),
                MessageService,
                DynamicDialogConfig,
                { provide: DynamicDialogRef, useValue: { close: vi.fn() } },
            ],
        });
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    async function selectCountryAndSave() {
        const dialog = fixture.nativeElement as HTMLElement;
        dialog.querySelector<HTMLElement>('p-select')!.click();
        fixture.detectChanges();
        await fixture.whenStable();
        dialog
            .querySelector<HTMLElement>('[role="option"][aria-label="Land"]')!
            .click();
        fixture.detectChanges();
        dialog
            .querySelector<HTMLButtonElement>('button[type="submit"]')!
            .click();
    }

    it('sends the selected tag type when creating a tag', async () => {
        fixture = TestBed.createComponent(TracklistTagFormDialogComponent);
        fixture.detectChanges();
        const name = fixture.nativeElement.querySelector(
            '#tag_name',
        ) as HTMLInputElement;
        name.value = 'Test-Tag';
        name.dispatchEvent(new Event('input'));
        await selectCountryAndSave();

        const request = http.expectOne({ method: 'POST', url: '/api/tags' });
        expect(request.request.body.tracklist_tag_type).toBe(
            TracklistTagType.COUNTRY,
        );
        request.flush({ id: 12 });
    });

    it('shows the saved type and sends the changed type when editing a tag', async () => {
        TestBed.inject(DynamicDialogConfig).data = {
            tag: {
                id: 12,
                tagName: 'Test-Tag',
                tracklistTagType: TracklistTagType.GENRE,
            },
        };
        fixture = TestBed.createComponent(TracklistTagFormDialogComponent);
        fixture.detectChanges();
        expect(
            fixture.nativeElement.querySelector('[role="combobox"]')
                .textContent,
        ).toContain('Genre');
        await selectCountryAndSave();

        const request = http.expectOne({
            method: 'PATCH',
            url: '/api/tags/12',
        });
        expect(request.request.body.tracklist_tag_type).toBe(
            TracklistTagType.COUNTRY,
        );
        request.flush({ id: 12 });
    });
});
