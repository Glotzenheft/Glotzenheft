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
import { MessageService } from '@openng/optimus-ui/api';
import { provideOptimus } from '@openng/optimus-ui/config';
import { DialogService } from '@openng/optimus-ui/dynamicdialog';
import { page } from 'vitest/browser';
import { SettingsService } from '../../../../../../core/settings/settings.service';
import { glassPreset } from '../../../../../../core/layout/glass-preset';
import { createSeriesEpisode } from '../../../../media/testing/media-detail.fixtures';
import { TRACKLIST_DIALOG_BREAKPOINTS, TRACKLIST_DIALOG_SIZE } from '../../../tracklist/models/constants/tracklist-dialog.constants';
import { TracklistEpisodeService } from '../../services/tracklist-episode.service';
import { TracklistEpisodeFormDialogComponent } from './tracklist-episode-form-dialog.component';

it.each([
    [320, 568],
    [375, 812],
    [960, 900],
    [961, 900],
    [1440, 900],
])('fits the episode calendar and dialog actions at %i × %i', async (width, height) => {
    await page.viewport(width, height);
    TestBed.configureTestingModule({
        providers: [
            provideOptimus({ theme: { preset: glassPreset } }),
            DialogService,
            MessageService,
            { provide: TracklistEpisodeService, useValue: {} },
        ],
    });
    TestBed.inject(SettingsService).updateContent({ imageMode: 'cover' });
    const ref = TestBed.inject(DialogService).open(TracklistEpisodeFormDialogComponent, {
        data: {
            tracklistId: 42,
            tracklistSeasonId: 50,
            tracklistName: 'Meine Serie',
            mediaAdult: true,
            episode: { ...createSeriesEpisode(), stillPath: '/episode.jpg' },
        },
        styleClass: 'glass-dialog',
        header: 'Episode hinzufügen',
        showHeader: true,
        closable: true,
        modal: true,
        width: TRACKLIST_DIALOG_SIZE.width,
        style: TRACKLIST_DIALOG_SIZE,
        breakpoints: TRACKLIST_DIALOG_BREAKPOINTS,
        contentStyle: { overflow: 'auto' },
    })!;
    try {
        await vi.waitFor(() => expect(document.querySelector('.episode-form')).toBeTruthy());
        const dialog = document.querySelector<HTMLElement>('.p-dialog')!;
        const close = dialog.querySelector<HTMLElement>('.p-dialog-close-button')!;
        const footer = dialog.querySelector('footer')!;
        await vi.waitFor(() => expect(dialog.getAnimations()).toHaveLength(0));
        const content = dialog.querySelector('.episode-form-content')!;
        expect(content.querySelector('img, p-image')).toBeNull();
        expect(content.querySelector('app-image-cover button')).toBeTruthy();
        expect(getComputedStyle(content).gridTemplateColumns.split(' ')).toHaveLength(width <= 960 ? 1 : 2);
        expect(close.getBoundingClientRect().width).toBeGreaterThanOrEqual(40);
        expect(close.offsetWidth).toBe(close.offsetHeight);
        expect(getComputedStyle(close).borderRadius).toBe('50%');
        expect(getComputedStyle(footer).backgroundImage).toContain('gradient');
        expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth + 1);

        dialog.querySelector<HTMLButtonElement>('.p-datepicker-dropdown')!.click();
        await vi.waitFor(() =>
            expect(document.querySelector('.p-datepicker-panel')?.closest('.p-dialog')).toBeNull(),
        );
        const calendar = document.querySelector<HTMLElement>('.p-datepicker-panel')!;
        await vi.waitFor(() => expect(calendar.parentElement!.getAnimations()).toHaveLength(0));
        expect(getComputedStyle(calendar).backgroundImage).toContain('gradient');
        expect(calendar.scrollWidth).toBeLessThanOrEqual(calendar.clientWidth + 1);
        const bounds = calendar.getBoundingClientRect();
        expect(bounds.right).toBeLessThanOrEqual(width + 1);
        expect(bounds.left).toBeGreaterThanOrEqual(0);
        expect(bounds.top).toBeGreaterThanOrEqual(0);
        expect(bounds.bottom).toBeLessThanOrEqual(height + 1);

        const day = calendar.querySelector<HTMLElement>(
            '.p-datepicker-day:not(.p-disabled):not(.p-datepicker-day-selected)',
        )!;
        day.click();
        await vi.waitFor(() =>
            expect(calendar.querySelector('.p-datepicker-day-selected')?.textContent).toBe(day.textContent),
        );
    } finally {
        ref.destroy();
    }
});
