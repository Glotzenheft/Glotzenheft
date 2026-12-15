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
import { By } from '@angular/platform-browser';
import { MessageService } from '@openng/optimus-ui/api';
import { provideOptimus } from '@openng/optimus-ui/config';
import {
    DynamicDialogConfig,
    DynamicDialogRef,
} from '@openng/optimus-ui/dynamicdialog';
import { PickList } from '@openng/optimus-ui/picklist';
import { Observable, of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { glassPreset } from '../../../../../../core/layout/glass-preset';
import { TracklistService } from '../../services/tracklist.service';
import { TracklistAssignmentDialogComponent } from './tracklist-assignment-dialog.component';

function item(id: number) {
    return {
        id,
        tracklistName: 'Liste ' + id,
        mediaName: 'Titel ' + id,
        mediaOriginalName: 'Original ' + id,
        mediaType: 'tv',
        mediaSeasonNumber: 2,
        tracklistSeasonCustomSeasonNumber: id === 1 ? 3 : null,
        tracklistSeasonCustomPartNumber: id === 1 ? 2 : null,
    };
}

function setup(save: () => Observable<void> = () => of(undefined as void)) {
    const search = vi.fn();
    const close = vi.fn();
    TestBed.configureTestingModule({
        providers: [
            MessageService,
            provideOptimus({ theme: { preset: glassPreset } }),
            { provide: TracklistService, useValue: { search } },
            {
                provide: DynamicDialogConfig,
                useValue: { data: { save, tracklists: [item(1), item(2)] } },
            },
            { provide: DynamicDialogRef, useValue: { close } },
        ],
    });
    const fixture = TestBed.createComponent(TracklistAssignmentDialogComponent);
    fixture.detectChanges();
    const picker: PickList = fixture.debugElement.query(
        By.directive(PickList),
    ).componentInstance;
    return {
        fixture,
        picker,
        component: fixture.componentInstance,
        search,
        close,
    };
}

describe('TracklistAssignmentDialogComponent', () => {
    it('focuses the available tracklists search when opened', async () => {
        const { fixture } = setup();
        await fixture.whenStable();
        expect(document.activeElement).toBe(fixture.nativeElement.querySelector('input[type="search"]'));
    });

    it('keeps the dialog open on failure and closes after a successful retry', () => {
        const first = new Subject<void>();
        const retry = new Subject<void>();
        const { component, fixture, close } = setup(vi.fn().mockReturnValueOnce(first).mockReturnValue(retry));
        const notify = vi.spyOn(TestBed.inject(MessageService), 'add');
        component.move([component.target()[0]], false);
        fixture.detectChanges();
        const button = fixture.nativeElement.querySelector('.actions p-button:last-child button');
        button.click();
        first.error(new Error('500'));
        fixture.detectChanges();
        expect(notify).toHaveBeenCalledWith(expect.objectContaining({ severity: 'error' }));
        expect(close).not.toHaveBeenCalled();
        button.click();
        expect(close).not.toHaveBeenCalled();
        retry.next();
        retry.complete();
        expect(close).toHaveBeenCalledWith(true);
        expect(notify).toHaveBeenCalledWith(expect.objectContaining({
            severity: 'success', life: 7000, detail: '1 Trackliste entfernt.',
        }));
    });

    it('keeps links across searches and limits bulk removal to visible rows', async () => {
        const { component, fixture, picker, search } = setup();
        search
            .mockReturnValueOnce(
                of({ page: 1, total_pages: 2, results: [item(1), item(3)] }),
            )
            .mockReturnValueOnce(
                of({ page: 2, total_pages: 2, results: [item(3), item(4)] }),
            );
        component.search('a');
        expect(search).not.toHaveBeenCalled();
        component.search(' abc ');
        await vi.waitFor(() => expect(search).toHaveBeenCalledWith('abc', 1));
        expect(component.more()).toBe(true);
        component.loadPage();
        expect(search).toHaveBeenLastCalledWith('abc', 2);
        expect(component.source().map((row) => row.id)).toEqual([3, 4]);
        fixture.detectChanges();
        picker.moveAllRight();
        component.search('other');
        component.filterLinked('Original 1');
        fixture.detectChanges();
        picker.moveAllLeft();
        component.search('');
        expect(component.changes()).toEqual({ added: [3, 4], removed: [1] });
        expect(component.source().map((row) => row.id)).toEqual([1]);
        component.move(component.source(), true);
        expect(component.changes().removed).toEqual([]);
    });

    it('sorts both lists by name and previews changes across searches', async () => {
        const { fixture, component, search } = setup();
        const host: HTMLElement = fixture.nativeElement;
        expect(host.textContent).toContain('S3P2');
        expect(host.textContent).toContain('S2');
        search.mockReturnValue(
            of({
                page: 1,
                total_pages: 1,
                results: [
                    {
                        ...item(4),
                        seasonNumber: 5,
                        customSeasonNumber: 1,
                        customPartNumber: 2,
                    },
                    item(3),
                ],
            }),
        );
        component.search('Liste');
        await vi.waitFor(() => expect(component.source().length).toBe(2));
        expect(component.source().map((row) => row.id)).toEqual([3, 4]);
        component.toggleSort();
        expect(component.source().map((row) => row.id)).toEqual([4, 3]);
        expect(component.target().map((row) => row.id)).toEqual([2, 1]);
        component.move([component.source()[0]], true);
        component.move(
            [component.target().find((row) => row.id === 1)!],
            false,
        );
        component.search('');
        fixture.detectChanges();
        const button = host.querySelector<HTMLButtonElement>(
            'app-assignment-changes button',
        )!;
        expect(button.textContent).toContain('+1 / −1');
        button.click();
        fixture.detectChanges();
        await vi.waitFor(() => {
            const sections = document.querySelectorAll('.p-dialog section');
            expect(sections[0].textContent).toContain('Liste 4');
            expect(sections[0].textContent).toContain('S1P2');
            expect(sections[1].textContent).toContain('Liste 1');
        });
    });

    it('cancels stale page requests and allows retry after errors', async () => {
        const { component, search } = setup();
        const response = new Subject();
        search
            .mockReturnValueOnce(of({ page: 1, total_pages: 2, results: [] }))
            .mockReturnValueOnce(response)
            .mockReturnValueOnce(throwError(() => new Error('offline')))
            .mockReturnValueOnce(
                of({ page: 1, total_pages: 1, results: [item(3)] }),
            );
        component.search('one');
        await vi.waitFor(() => expect(component.more()).toBe(true));
        component.loadPage();
        expect(response.observed).toBe(true);
        component.search('two');
        expect(response.observed).toBe(false);
        await vi.waitFor(() => expect(component.failed()).toBe(true));
        component.loadPage();
        expect(search).toHaveBeenLastCalledWith('two', 1);
        expect(component.failed()).toBe(false);
        expect(component.source().length).toBe(1);
    });

    it('renders two searches and stacked lists on mobile without overflow', async () => {
        await page.viewport(375, 812);
        const { fixture } = setup();
        await fixture.whenStable();
        const host: HTMLElement = fixture.nativeElement;
        host.style.width = '310px';
        expect(host.querySelectorAll('input[type=search]').length).toBe(2);
        expect(host.textContent).toContain('Gib mindestens zwei Zeichen ein');
        expect(host.textContent).toContain('S3');
        const lists = host.querySelectorAll('.p-listbox');
        expect(lists[1].getBoundingClientRect().top).toBeGreaterThan(
            lists[0].getBoundingClientRect().bottom,
        );
        expect(host.scrollWidth).toBeLessThanOrEqual(host.clientWidth);
    });
});
