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
import { DialogService } from '@openng/optimus-ui/dynamicdialog';
import { provideOptimus } from '@openng/optimus-ui/config';
import { of } from 'rxjs';
import { page, userEvent } from 'vitest/browser';
import { glassPreset } from '../../../../../core/layout/glass-preset';
import { provideAppTesting } from '../../../../../../testing/app-test-providers';
import { createSeriesSeason, createSeriesTracklist } from '../../../media/testing/media-detail.fixtures';
import { MediaType } from '../../../media/models/enums/media-type.enum';
import { TracklistTagAssignmentDialogComponent } from '../../../tags/tracklist-tag/components/tracklist-tag-assignment-dialog/tracklist-tag-assignment-dialog.component';
import { TracklistTagService } from '../../../tags/tracklist-tag/services/tracklist-tag.service';
import { TracklistFormDialogComponent } from './tracklist-form-dialog/tracklist-form-dialog.component';
import { TracklistSeasonEpisodesDialogComponent } from './tracklist-season-episodes-dialog/tracklist-season-episodes-dialog.component';
import {
    TRACKLIST_DIALOG_BREAKPOINTS,
    TRACKLIST_DIALOG_SIZE,
    TRACKLIST_EDITOR_CONTENT_STYLE,
    TAG_ASSIGNMENT_DIALOG_OPTIONS,
} from '../models/constants/tracklist-dialog.constants';

const tracklist = createSeriesTracklist();
const cases = {
    create: {
        component: TracklistFormDialogComponent,
        data: {
            mode: 'create',
            mediaType: MediaType.MOVIE,
            media: { id: 1, name: 'Film', firstAirDate: null },
        },
    },
    edit: { component: TracklistFormDialogComponent, data: { mode: 'edit', tracklist } },
    tags: { component: TracklistTagAssignmentDialogComponent, data: { tags: [], save: () => of(undefined) } },
    template: { component: TracklistTagAssignmentDialogComponent, data: { tags: [], templateMode: true } },
    episodes: {
        component: TracklistSeasonEpisodesDialogComponent,
        data: {
            tracklistName: 'Meine Serie',
            season: tracklist.tracklistSeason,
            episodes: createSeriesSeason().episodes,
        },
    },
};

describe.each([320, 390, 760, 761, 1440])('Tracklist dialogs at %i px', (width) => {
    it.each(['create', 'edit', 'tags', 'template', 'episodes'] as const)(
        'keeps the %s footer accessible',
        async (mode) => {
            const height = width === 320 ? 568 : 850;
            await page.viewport(width, height);
            TestBed.configureTestingModule({
                providers: [
                    ...provideAppTesting(),
                    provideOptimus({ theme: { preset: glassPreset } }),
                    DialogService,
                    { provide: TracklistTagService, useValue: { getAllTags: () => of([]), getTemplates: () => of([]) } },
                ],
            });
            const { component, data } = cases[mode];
            const form = mode === 'create' || mode === 'edit';
            const ref = TestBed.inject(DialogService).open<unknown>(component, {
                data,
                modal: true,
                showHeader: form,
                closable: form,
                header: 'Trackliste',
                width: TRACKLIST_DIALOG_SIZE.width,
                style: TRACKLIST_DIALOG_SIZE,
                contentStyle: TRACKLIST_EDITOR_CONTENT_STYLE,
                ...(mode === 'tags' || mode === 'template' ? TAG_ASSIGNMENT_DIALOG_OPTIONS : {}),
                breakpoints: TRACKLIST_DIALOG_BREAKPOINTS,
                styleClass: 'glass-dialog',
            })!;
            try {
                await vi.waitFor(() => expect(document.querySelector('.tracklist-footer')).toBeTruthy());
                const dialog = document.querySelector<HTMLElement>('.p-dialog')!;
                await vi.waitFor(() => expect(dialog.getAnimations()).toHaveLength(0));
                const footer = () => dialog.querySelector<HTMLElement>('.tracklist-footer')!;
                const check = () => {
                    const bar = footer();
                    expect(bar.scrollWidth).toBeLessThanOrEqual(bar.clientWidth + 1);
                    expect(bar.getBoundingClientRect().bottom).toBeLessThan(height);
                    expect(bar.getBoundingClientRect().right).toBeLessThanOrEqual(width);
                    const primary = getComputedStyle(bar.querySelector('.footer-primary')!);
                    expect(primary.fontWeight).toBe('700');
                    expect(primary.color).toBe(primary.borderTopColor);
                    expect(primary.backgroundImage).toContain('gradient');
                    const visible = Array.from(bar.querySelectorAll('button')).filter((b) => b.offsetWidth);
                    expect(visible.length).toBeGreaterThanOrEqual(2);
                    expect(visible.at(-1)!.classList.contains('footer-primary')).toBe(true);
                    expect(visible[0].offsetTop).toBe(visible.at(-1)!.offsetTop);
                    return visible.map((b) => b.textContent!.trim());
                };
                const actions = check();
                if (mode === 'tags' || mode === 'template') {
                    const lists = dialog.querySelectorAll<HTMLElement>('.p-listbox-list-container');
                    expect(lists).toHaveLength(2);
                    if (width > 760) {
                        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
                        for (const list of lists) {
                            expect(list.clientHeight).toBeGreaterThanOrEqual(height - 24 * rem);
                        }
                    }
                    expect(footer().querySelector('app-assignment-changes')!.textContent).toContain('+0 / −0');
                }
                if (form) {
                    expect(actions).toEqual(
                        mode === 'create'
                            ? ['Abbrechen', 'Anlegen']
                            : width <= 640
                              ? ['Löschen', 'Speichern']
                              : ['Abbrechen', 'Löschen', 'Speichern'],
                    );
                } else if (mode === 'template') {
                    const content = dialog.querySelector<HTMLElement>('.tag-content')!;
                    expect(content.scrollWidth).toBeLessThanOrEqual(content.clientWidth + 1);
                    expect(content.querySelector<HTMLInputElement>('#color')!.offsetWidth).toBeGreaterThan(55);
                    const name = content.querySelector<HTMLElement>('#template-name')!.getBoundingClientRect();
                    const pick = content.querySelector<HTMLElement>('p-picklist')!.getBoundingClientRect();
                    const fields = content.querySelector<HTMLElement>('.template-fields')!.getBoundingClientRect();
                    expect(name.width).toBeGreaterThan(content.clientWidth - 12);
                    expect(name.bottom).toBeLessThan(pick.top);
                    expect(fields.top).toBeGreaterThanOrEqual(pick.bottom - 1);
                    const color = content.querySelector<HTMLElement>('.template-color')!;
                    const description = content.querySelector<HTMLElement>('.description')!;
                    expect(description.getBoundingClientRect().top).toBeGreaterThan(color.getBoundingClientRect().bottom);
                    content.scrollTop = content.scrollHeight;
                    expect(description.getBoundingClientRect().bottom).toBeLessThanOrEqual(footer().getBoundingClientRect().top + 1);
                    check();
                } else if (mode === 'tags') {
                    const paste = dialog.querySelector<HTMLButtonElement>(
                        '.glass-header-actions [aria-label="Tag-IDs einfügen"]',
                    )!;
                    expect(paste).toBeTruthy();
                    if (width === 1440) {
                        await userEvent.hover(paste);
                        await expect
                            .poll(() => document.querySelector('.p-tooltip-text')?.textContent)
                            .toBe('Tag-IDs einfügen');
                    }
                    const close = dialog.querySelector<HTMLButtonElement>(
                        '[aria-label="Tags verwalten schließen"]',
                    )!;
                    close.click();
                    await vi.waitFor(() => expect(dialog.isConnected).toBe(false));
                } else {
                    if (width <= 640) {
                        expect(footer().offsetHeight).toBeLessThan(80);
                        footer().querySelector<HTMLButtonElement>('.more')!.click();
                        await vi.waitFor(() =>
                            expect(
                                footer().querySelector<HTMLElement>('.bulk-actions')!.offsetWidth,
                            ).toBeGreaterThan(0),
                        );
                        check();
                        expect(footer().offsetHeight).toBeLessThan(150);
                        expect(footer().querySelector<HTMLElement>('.bulk-actions span')!.offsetWidth).toBeGreaterThan(0);
                    } else {
                        const close = dialog.querySelector<HTMLButtonElement>('[aria-label="Editor schließen"]')!;
                        expect(close.offsetWidth).toBe(40);
                        expect(close.offsetHeight).toBe(40);
                        expect(footer().offsetHeight).toBeLessThan(80);
                        const bulk = footer().querySelectorAll<HTMLButtonElement>('.bulk-actions button');
                        expect(bulk).toHaveLength(3);
                        expect(bulk[0].getBoundingClientRect().left).toBeGreaterThan(
                            footer().querySelector('.pick')!.getBoundingClientRect().right,
                        );
                        expect(bulk[2].getBoundingClientRect().right).toBeLessThan(
                            footer().querySelector('.footer-primary')!.getBoundingClientRect().left,
                        );
                        const tooltips = [
                            'Alle als geschaut markieren',
                            'Alle als nicht geschaut markieren',
                            'Zurücksetzen',
                        ];
                        for (const [index, button] of bulk.entries()) {
                            expect(button.querySelector('span')!.offsetWidth).toBe(0);
                            await userEvent.hover(button);
                            await expect.poll(() => document.querySelector('.p-tooltip-text')?.textContent)
                                .toBe(tooltips[index]);
                        }
                    }
                    footer().querySelector<HTMLButtonElement>('.pick')!.click();
                    await vi.waitFor(() => expect(footer().querySelector('.restore')).toBeTruthy());
                    expect(check()).toContain('Übernehmen');
                }
            } finally {
                ref.destroy();
            }
        },
    );
});
