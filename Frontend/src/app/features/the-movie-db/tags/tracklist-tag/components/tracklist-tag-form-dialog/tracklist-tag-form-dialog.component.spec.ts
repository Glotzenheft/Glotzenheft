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
import { provideOptimus } from '@openng/optimus-ui/config';
import { glassPreset } from '../../../../../../core/layout/glass-preset';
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
                provideOptimus({ theme: { preset: glassPreset } }),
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

    it.each([320, 1024])('keeps clear buttons round and separate from the inputs at %i px', async width => {
        await page.viewport(width, 800);
        fixture = TestBed.createComponent(TracklistTagFormDialogComponent);
        const form = fixture.componentInstance.form;
        form.patchValue({ color: '#123456', tracklist_id: 42 });
        fixture.detectChanges();
        await fixture.whenStable();
        const host: HTMLElement = fixture.nativeElement;
        for (const id of ['color', 'tracklist_id'] as const) {
            const field = host.querySelector<HTMLInputElement>('input#' + id)!;
            const group = field.closest<HTMLElement>('.custom-color-group, .custom-input-group')!;
            const clear = group.querySelector<HTMLButtonElement>('button.glass-clear')!;
            const bounds = clear.getBoundingClientRect();
            if (id === 'color') {
                const random = group.querySelector<HTMLButtonElement>('button[aria-label="Zufällige Farbe auswählen"]')!;
                const rect = random.getBoundingClientRect();
                expect(rect.left).toBeGreaterThan(field.getBoundingClientRect().right);
                expect(rect.right).toBeLessThan(bounds.left);
                expect(rect.width).toBe(bounds.width);
                clear.click();
                fixture.detectChanges();
                expect(field.value).toBe('');
                random.click();
                fixture.detectChanges();
                expect(field.value).toMatch(/^#[0-9a-f]{6}$/);
                expect(group.querySelector<HTMLInputElement>('input[type=color]')!.value).toBe(field.value);
            }
            expect(bounds.width).toBeGreaterThanOrEqual(44);
            expect(bounds.height).toBe(bounds.width);
            expect(getComputedStyle(clear).borderRadius).toBe('50%');
            expect(bounds.left).toBeGreaterThan(field.getBoundingClientRect().right);
            expect(bounds.right).toBeLessThanOrEqual(group.getBoundingClientRect().right + 1);
            expect(clear.disabled).toBe(false);
            clear.click();
            fixture.detectChanges();
            expect(form.controls[id].value).toBeNull();
            expect(clear.disabled).toBe(true);
        }
    });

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
