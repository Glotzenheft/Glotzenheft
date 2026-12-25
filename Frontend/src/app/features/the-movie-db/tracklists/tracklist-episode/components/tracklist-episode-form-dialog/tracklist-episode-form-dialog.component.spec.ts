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

import type { MockedObject } from 'vitest';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import {
    DynamicDialogConfig,
    DynamicDialogRef,
} from '@openng/optimus-ui/dynamicdialog';
import { of, Subject, throwError } from 'rxjs';
import {
    createEpisodeSighting,
    createSeriesEpisode,
} from '../../../../media/testing/media-detail.fixtures';
import { TracklistEpisodeDetailDataDto } from '../../../tracklist/models/response/tracklist-season/tracklist-episode/tracklist-episode-detail-data.dto';
import { TracklistEpisodeDialogData } from '../../models/tracklist-episode-dialog-data';
import { TracklistEpisodeService } from '../../services/tracklist-episode.service';
import { TracklistEpisodeFormDialogComponent } from './tracklist-episode-form-dialog.component';

describe('TracklistEpisodeFormDialogComponent', () => {
    let api: MockedObject<Pick<TracklistEpisodeService, 'createTracklistEpisode' | 'updateTracklistEpisode' | 'deleteTracklistEpisode'>>;
    let ref: MockedObject<Pick<DynamicDialogRef, 'close'>>;
    let confirmation: MockedObject<Pick<ConfirmationService, 'confirm'>>;
    let config: DynamicDialogConfig<TracklistEpisodeDialogData>;

    beforeEach(() => {
        api = {
            createTracklistEpisode: vi
                .fn()
                .mockName('TracklistEpisodeService.createTracklistEpisode'),
            updateTracklistEpisode: vi
                .fn()
                .mockName('TracklistEpisodeService.updateTracklistEpisode'),
            deleteTracklistEpisode: vi
                .fn()
                .mockName('TracklistEpisodeService.deleteTracklistEpisode'),
        };
        api.createTracklistEpisode.mockReturnValue(of(createEpisodeSighting()));
        api.updateTracklistEpisode.mockReturnValue(of(createEpisodeSighting()));
        api.deleteTracklistEpisode.mockReturnValue(of(undefined));
        ref = {
            close: vi.fn().mockName('DynamicDialogRef.close'),
        };
        confirmation = {
            confirm: vi.fn().mockName('ConfirmationService.confirm'),
        };
    });

    function create(edit = false): TracklistEpisodeFormDialogComponent {
        config = {
            closable: true,
            closeOnEscape: true,
            data: {
                tracklistId: 42,
                tracklistSeasonId: 50,
                tracklistName: 'My series',
                mediaAdult: false,
                episode: createSeriesEpisode(),
                sighting: edit ? createEpisodeSighting() : undefined,
            },
        };
        TestBed.configureTestingModule({
            providers: [
                { provide: TracklistEpisodeService, useValue: api },
                { provide: DynamicDialogConfig, useValue: config },
                { provide: DynamicDialogRef, useValue: ref },
                { provide: ConfirmationService, useValue: confirmation },
                {
                    provide: MessageService,
                    useValue: {
                        add: vi.fn().mockName('MessageService.add'),
                    },
                },
                {
                    provide: ChangeDetectorRef,
                    useValue: { markForCheck: () => {} },
                },
            ],
        });
        return TestBed.runInInjectionContext(
            () => new TracklistEpisodeFormDialogComponent(),
        );
    }

    it('allows a new sighting with no known watch date', () => {
        // Arrange
        const component = create();
        component.form.controls.watchDateTime.setValue(null);

        // Act
        component.save();

        // Assert
        expect(api.createTracklistEpisode).toHaveBeenCalledExactlyOnceWith({
            tracklist_id: 42,
            tracklist_season_id: 50,
            episode_id: 60,
            watch_date_time: null,
        });
        expect(ref.close).toHaveBeenCalledExactlyOnceWith({
            action: 'saved',
            episode: createEpisodeSighting(),
        });
    });

    it('preserves an unknown watch date when editing instead of replacing it with now', () => {
        // Arrange
        const component = create(true);

        // Act
        const initial = component.form.getRawValue();

        // Assert
        expect(initial.watchDateTime).toBeNull();
    });

    it('updates by sighting ID and serializes local time without a UTC shift', () => {
        // Arrange
        const component = create(true);
        component.form.controls.watchDateTime.setValue(
            new Date(2026, 9, 28, 23, 45, 12),
        );

        // Act
        component.save();

        // Assert
        expect(api.updateTracklistEpisode).toHaveBeenCalledExactlyOnceWith(70, {
            watch_date_time: '2026-10-28 23:45:12',
        });
        expect(api.createTracklistEpisode).not.toHaveBeenCalled();
    });

    it('blocks an invalid date', () => {
        // Arrange
        const component = create();
        component.form.controls.watchDateTime.setValue(new Date(NaN));

        // Act
        component.save();

        // Assert
        expect(api.createTracklistEpisode).not.toHaveBeenCalled();
        expect(component.form.invalid).toBe(true);
        expect(ref.close).not.toHaveBeenCalled();
    });

    it('blocks duplicate requests and closing while saving', () => {
        // Arrange
        const pending = new Subject<TracklistEpisodeDetailDataDto>();
        api.createTracklistEpisode.mockReturnValue(pending);
        const component = create();

        // Act
        component.save();
        component.save();
        component.cancel();

        // Assert
        expect(api.createTracklistEpisode).toHaveBeenCalledTimes(1);
        expect(config.closable).toBe(false);
        expect(config.closeOnEscape).toBe(false);
        expect(component.form.disabled).toBe(true);
        expect(ref.close).not.toHaveBeenCalled();
    });

    it('deletes only after confirmation and returns the sighting ID', () => {
        // Arrange
        const component = create(true);

        // Act
        component.confirmDelete();
        const callsBeforeConfirmation = vi.mocked(api.deleteTracklistEpisode)
            .mock.calls.length;
        vi.mocked(confirmation.confirm).mock.lastCall![0].accept?.();

        // Assert
        expect(callsBeforeConfirmation).toBe(0);
        expect(api.deleteTracklistEpisode).toHaveBeenCalledExactlyOnceWith(70);
        expect(ref.close).toHaveBeenCalledExactlyOnceWith({
            action: 'deleted',
            tracklistEpisodeId: 70,
        });
    });

    it('retains the input and permits an immediate retry after an error', () => {
        // Arrange
        api.updateTracklistEpisode
            .mockReturnValueOnce(
                throwError(() => new HttpErrorResponse({ status: 500 })),
            )
            .mockReturnValueOnce(of(createEpisodeSighting()));
        const component = create(true);
        const date = new Date(2026, 9, 28, 20);
        component.form.controls.watchDateTime.setValue(date);

        // Act
        component.save();
        const afterError = component.error();
        const dateAfterError = component.form.controls.watchDateTime.value;
        component.save();

        // Assert
        expect(afterError).toBeTruthy();
        expect(dateAfterError).toEqual(date);
        expect(config.closable).toBe(true);
        expect(api.updateTracklistEpisode).toHaveBeenCalledTimes(2);
        expect(ref.close).toHaveBeenCalledTimes(1);
    });

    it('cancels without saving or deleting', () => {
        // Arrange
        const component = create();

        // Act
        component.cancel();

        // Assert
        expect(ref.close).toHaveBeenCalledTimes(1);
        expect(api.createTracklistEpisode).not.toHaveBeenCalled();
        expect(api.deleteTracklistEpisode).not.toHaveBeenCalled();
    });
});
