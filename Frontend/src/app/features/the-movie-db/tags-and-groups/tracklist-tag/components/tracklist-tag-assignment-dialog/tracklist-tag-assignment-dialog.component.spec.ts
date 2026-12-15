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
import { provideOptimus } from '@openng/optimus-ui/config';
import { glassPreset } from '../../../../../../core/layout/glass-preset';

import { TracklistTagType } from '../../models/tracklist-tag-type.enum';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import {
    DynamicDialogConfig,
    DynamicDialogRef,
} from '@openng/optimus-ui/dynamicdialog';
import { PickList } from '@openng/optimus-ui/picklist';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { TracklistTagService } from '../../services/tracklist-tag.service';
import { TracklistTagAssignmentDialogComponent } from './tracklist-tag-assignment-dialog.component';

describe('TracklistTagAssignmentDialogComponent', () => {
    function setup(count = 3) {
        const tags = Array.from({ length: count }, (_, i) => i + 1).map(
            (id) => ({
                tracklistTagType:
                    id === 2
                        ? TracklistTagType.YEAR
                        : TracklistTagType.PRODUCTION_COMPANY,
                id,
                color: id === 2 ? '#009966' : null,
                tracklistCounter: id === 2 ? 0 : 1234,
                tagName: 'Test'.repeat(20) + id,
            }),
        );
        const existing = [{ ...tags[0], tracklistCounter: 0 }];
        const close = vi.fn();
        TestBed.configureTestingModule({
            providers: [
                provideOptimus({ theme: { preset: glassPreset } }),
                {
                    provide: DynamicDialogConfig,
                    useValue: { data: { tags: existing } },
                },
                { provide: DynamicDialogRef, useValue: { close } },
                {
                    provide: TracklistTagService,
                    useValue: { getAllTags: () => of(tags) },
                },
            ],
        });
        const fixture = TestBed.createComponent(
            TracklistTagAssignmentDialogComponent,
        );
        fixture.detectChanges();
        return {
            fixture,
            existing,
            close,
            component: fixture.componentInstance,
        };
    }

    it('shows the saved count with a colored or neutral border in both lists', () => {
        const { fixture } = setup();
        const host: HTMLElement = fixture.nativeElement;
        const counts = host.querySelectorAll<HTMLElement>('.type + .count');
        expect(counts[0].innerText.trim()).toMatch(/^0/);
        expect(getComputedStyle(counts[0]).borderColor).toBe(
            'rgb(0, 153, 102)',
        );
        expect(counts[2].textContent).toContain('1234');
        expect(counts[2].style.borderColor).toBe('');
        expect(getComputedStyle(counts[2]).borderStyle).toBe('solid');
    });

    it('merges clipboard IDs once and returns only the changed associations', async () => {
        const { fixture, existing, close, component } = setup();
        const picker: PickList = fixture.debugElement.query(
            By.directive(PickList),
        ).componentInstance;
        picker.selectedItemsSource = [component.source()[0]];
        const read = vi
            .spyOn(navigator.clipboard, 'readText')
            .mockResolvedValue('1,2,2,999');
        try {
            await component.pasteIds();
            fixture.detectChanges();
            await component.pasteIds();
        } finally {
            read.mockRestore();
        }
        expect(picker.selectedItemsSource).toEqual([]);
        expect(component.target().map((tag) => tag.id)).toEqual([1, 2]);
        picker.selectedItemsTarget = [component.target()[0]];
        picker.moveLeft();
        component.save();
        expect(close).toHaveBeenCalledWith({ added: [2], removed: [1] });
        expect(existing.map((tag) => tag.id)).toEqual([1]);
    });

    it('sorts both lists and keeps hidden associations during bulk moves', () => {
        const { fixture, component, close } = setup(5);
        component.toggleSort();
        expect(component.source().map((tag) => tag.id)).toEqual([5, 4, 3, 2]);
        component.filterCategories([TracklistTagType.YEAR]);
        fixture.detectChanges();
        expect(component.target()).toEqual([]);
        const picker: PickList = fixture.debugElement.query(
            By.directive(PickList),
        ).componentInstance;
        expect(picker.source()).toEqual(component.source());
        picker.moveAllRight();
        component.filterCategories(null);
        expect(component.target().map((tag) => tag.id)).toEqual([2, 1]);
        component.toggleSort();
        expect(component.target().map((tag) => tag.id)).toEqual([1, 2]);
        component.filterCategories([TracklistTagType.PRODUCTION_COMPANY]);
        component.save();
        expect(close).toHaveBeenCalledWith({ added: [2], removed: [] });
    });

    it('counts hidden changes and removes reverted edits from the preview', async () => {
        const { fixture, component } = setup();
        const host: HTMLElement = fixture.nativeElement;
        const button = host.querySelector<HTMLButtonElement>(
            'app-assignment-changes button',
        )!;
        expect(button.disabled).toBe(true);
        const first = component.target()[0];
        const second = component.source()[0];
        component.move([first], false);
        component.move([second], true);
        component.filterCategories([TracklistTagType.YEAR]);
        fixture.detectChanges();
        expect(button.textContent).toContain('+1 / −1');
        button.click();
        fixture.detectChanges();
        await vi.waitFor(() => {
            const sections = document.querySelectorAll('.p-dialog section');
            expect(sections[0].textContent).toContain(second.tagName);
            expect(sections[1].textContent).toContain(first.tagName);
        });
        component.move([first], true);
        component.move([second], false);
        fixture.detectChanges();
        expect(button.disabled).toBe(true);
    });

    it('stacks both lists without horizontal overflow on mobile', async () => {
        await page.viewport(375, 812);
        const { fixture } = setup(40);
        await fixture.whenStable();
        const host: HTMLElement = fixture.nativeElement;
        host.style.width = '310px';
        const lists = host.querySelectorAll('.p-listbox');
        expect(lists[1].getBoundingClientRect().top).toBeGreaterThan(
            lists[0].getBoundingClientRect().bottom,
        );
        const pills = host.querySelectorAll(
            '.entry:first-of-type > span, .p-listbox input, p-multiselect',
        );
        expect(host.querySelectorAll('.p-listbox input').length).toBe(2);
        for (const pill of pills) {
            expect(
                parseFloat(getComputedStyle(pill).borderRadius),
            ).toBeGreaterThanOrEqual(pill.clientHeight / 2);
        }
        const entries = host.querySelectorAll('.entry');
        expect(entries[1].getBoundingClientRect().top).toBeGreaterThanOrEqual(
            entries[0].getBoundingClientRect().bottom,
        );
        expect(entries[1].scrollWidth).toBeLessThanOrEqual(
            entries[1].clientWidth,
        );
        expect(entries[1].textContent).not.toContain('#');
        expect(host.scrollWidth).toBeLessThanOrEqual(host.clientWidth);
    });
});
