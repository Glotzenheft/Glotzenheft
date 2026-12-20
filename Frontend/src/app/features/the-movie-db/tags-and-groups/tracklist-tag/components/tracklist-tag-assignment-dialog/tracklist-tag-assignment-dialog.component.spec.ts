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
import { MessageService } from '@openng/optimus-ui/api';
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
import { of, Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { TracklistTagService } from '../../services/tracklist-tag.service';
import { TracklistTagAssignmentDialogComponent } from './tracklist-tag-assignment-dialog.component';

describe('TracklistTagAssignmentDialogComponent', () => {
    function setup(count = 3, delayed = false) {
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
        const response = new Subject<typeof tags>();
        const existing = [{ ...tags[0], tracklistCounter: 0 }];
        const close = vi.fn();
        const save = vi.fn(() => of(undefined as void));
        TestBed.configureTestingModule({
            providers: [
                MessageService,
                provideOptimus({ theme: { preset: glassPreset } }),
                {
                    provide: DynamicDialogConfig,
                    useValue: { data: { tags: existing, save } },
                },
                { provide: DynamicDialogRef, useValue: { close } },
                {
                    provide: TracklistTagService,
                    useValue: { getAllTags: () => delayed ? response : of(tags) },
                },
            ],
        });
        const fixture = TestBed.createComponent(
            TracklistTagAssignmentDialogComponent,
        );
        fixture.detectChanges();
        return {
            fixture,
            response,
            existing,
            save,
            tags,
            close,
            component: fixture.componentInstance,
        };
    }

    it('keeps the picklist position and applies category and sort choices made during loading', async () => {
        const { fixture, response, tags, component } = setup(6, true);
        await fixture.whenStable();
        const host: HTMLElement = fixture.nativeElement;
        const list = host.querySelector('p-picklist')!;
        const top = list.getBoundingClientRect().top;
        expect(host.querySelector('p-multiselect')!.getBoundingClientRect().height).toBeGreaterThan(0);
        host.querySelector<HTMLButtonElement>('.sort-tags')!.click();
        component.filterCategories([TracklistTagType.PRODUCTION_COMPANY]);
        fixture.detectChanges();
        response.next(tags);
        fixture.detectChanges();
        await fixture.whenStable();
        expect(component.source().map(tag => tag.id)).toEqual([6, 5, 4, 3]);
        expect(list.getBoundingClientRect().top).toBeCloseTo(top, 0);
    });

    it('keeps both scrollbars above the rounded bottom corners', async () => {
        await page.viewport(1440, 850);
        const { fixture, component } = setup(80);
        component.move(component.source().slice(0, 39), true);
        fixture.detectChanges();
        await fixture.whenStable();
        const host: HTMLElement = fixture.nativeElement;
        const lists = host.querySelectorAll<HTMLElement>('.p-listbox');
        expect(lists).toHaveLength(2);
        for (const list of lists) {
            const scroll = list.querySelector<HTMLElement>('.p-listbox-list-container')!;
            scroll.scrollTop = scroll.scrollHeight;
            expect(scroll.scrollTop).toBeGreaterThan(0);
            const radius = parseFloat(getComputedStyle(list).borderBottomRightRadius);
            expect(list.getBoundingClientRect().bottom - scroll.getBoundingClientRect().bottom)
                .toBeGreaterThanOrEqual(radius);
        }
    });

    it('focuses and filters the available tags before the request completes', async () => {
        const { fixture, response, tags } = setup(4, true);
        await fixture.whenStable();
        const host: HTMLElement = fixture.nativeElement;
        const [source, target] = host.querySelectorAll('.p-listbox');
        const input = source.querySelector('input')!;
        expect(document.activeElement).toBe(input);
        expect(source.querySelector('p-skeleton')).not.toBeNull();
        expect(target.querySelector('.name')?.textContent).toBe(tags[0].tagName);
        input.value = 'anime';
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        expect(source.querySelector('p-skeleton')).not.toBeNull();
        Object.assign(tags[1], { tagName: '9Lana', description: 'Anime' });
        tags[2].tagName = 'Anime';
        response.next(tags);
        fixture.detectChanges();
        expect(source.querySelector('p-skeleton')).toBeNull();
        expect(document.activeElement).toBe(input);
        expect(input.value).toBe('anime');
        expect(Array.from(source.querySelectorAll('.name'), node => node.textContent)).toEqual(['Anime', '9Lana']);
        const picker: PickList = fixture.debugElement.query(By.directive(PickList)).componentInstance;
        picker.moveAllRight();
        expect(fixture.componentInstance.added().map(tag => tag.id)).toEqual([3, 2]);
    });

    it('prioritizes exact names over partial names and descriptions on both sides', () => {
        const { component, tags, fixture } = setup(4);
        Object.assign(tags[1], { tagName: '9Lana', description: 'Anime' });
        tags[2].tagName = 'Anime Club';
        tags[3].tagName = 'Anime';
        for (const side of ['source', 'target'] as const) {
            fixture.detectChanges();
            const inputs = fixture.nativeElement.querySelectorAll('p-picklist input');
            const input = inputs[side === 'source' ? 0 : 1];
            input.value = 'Anime';
            input.dispatchEvent(new Event('input'));
            fixture.detectChanges();
            const list = input.closest('.p-listbox');
            const names = Array.from(list.querySelectorAll('.name'), (node: HTMLElement) => node.textContent);
            expect(names).toEqual(['Anime', 'Anime Club', '9Lana']);
            component.move(component.source(), true);
        }
    });

    it('reports the number of added tags', () => {
        const { component } = setup(6);
        const notify = vi.spyOn(TestBed.inject(MessageService), 'add');
        component.move(component.source(), true);
        component.save();
        expect(notify).toHaveBeenCalledWith(expect.objectContaining({ detail: '5 Tags hinzugefügt.' }));
    });

    it('guards the header close button during saves and returns partial changes on close', () => {
        const {component, fixture, close, save} = setup();
        const request = new Subject<void>();
        save.mockReturnValueOnce(request);
        component.move([component.source()[0]], true);
        component.move([component.target().find(tag => tag.id === 1)!], false);
        component.save();
        fixture.detectChanges();
        const button: HTMLButtonElement = fixture.nativeElement.querySelector('[aria-label="Tags verwalten schließen"]');
        expect(button.disabled).toBe(true);
        request.next();
        request.error(new Error('500'));
        fixture.detectChanges();
        button.click();
        expect(close).toHaveBeenCalledExactlyOnceWith(true);
    });

    it('keeps edits on failure and retries only outstanding changes', () => {
        const { component, close, save } = setup();
        const request = new Subject<void>();
        save.mockReturnValueOnce(request);
        const notify = vi.spyOn(TestBed.inject(MessageService), 'add');
        component.move([component.source()[0]], true);
        component.move(component.target().slice(0, 1), false);
        component.save();
        component.save();
        request.next();
        expect(save).toHaveBeenCalledTimes(1);
        expect(close).not.toHaveBeenCalled();
        request.error(new Error('500'));
        expect(close).not.toHaveBeenCalled();
        expect(notify).toHaveBeenCalledWith(expect.objectContaining({ severity: 'error' }));
        component.save();
        expect(save).toHaveBeenLastCalledWith({ added: [], removed: [1] });
        expect(notify).toHaveBeenLastCalledWith(expect.objectContaining({
            detail: '1 Tag hinzugefügt und 1 Tag entfernt.',
        }));
        expect(close).toHaveBeenCalledWith(true);
    });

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
        const { fixture, existing, save, close, component } = setup();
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
        expect(close).toHaveBeenCalledWith(true);
        expect(save).toHaveBeenCalledWith({ added: [2], removed: [1] });
        expect(existing.map((tag) => tag.id)).toEqual([1]);
    });

    it('sorts both lists and keeps hidden associations during bulk moves', () => {
        const { fixture, component, save, close } = setup(5);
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
        expect(close).toHaveBeenCalledWith(true);
        expect(save).toHaveBeenCalledWith({ added: [2], removed: [] });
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
        host.style.width = '265px';
        fixture.componentInstance.move(fixture.componentInstance.source(), true);
        fixture.detectChanges();
        const bar = host.querySelector('footer')!;
        expect(bar.textContent).toContain('+39 / −0');
        expect(bar.scrollWidth).toBeLessThanOrEqual(bar.clientWidth);
        expect(bar.offsetHeight).toBeLessThan(80);
    });
});
