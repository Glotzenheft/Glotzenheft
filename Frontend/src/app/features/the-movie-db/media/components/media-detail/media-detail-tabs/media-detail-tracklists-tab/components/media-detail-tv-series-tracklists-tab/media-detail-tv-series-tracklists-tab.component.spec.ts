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
import { AssignmentData } from '../../../../../../../tags/tracklist-tag/services/assignment-save';

import type { MockedObject } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { MessageService, ConfirmationService } from '@openng/optimus-ui/api';
import { provideHttpClient } from '@angular/common/http';
import {
    DialogService,
    DynamicDialogRef,
} from '@openng/optimus-ui/dynamicdialog';
import { of, Subject, throwError } from 'rxjs';
import { MediaDetailStateService } from '../../../../../../services/media-detail-state.service';
import { MediaDetailService } from '../../../../../../services/media-detail.service';
import { TracklistFormDialogService } from '../../../../../../../tracklists/tracklist/services/tracklist-form-dialog.service';
import { TracklistSelectionService } from '../../../../../../../tracklists/tracklist/services/tracklist-selection.service';
import { TracklistService } from '../../../../../../../tracklists/tracklist/services/tracklist.service';
import { TracklistTagAssociationService } from '../../../../../../../tags/tracklist-tag/services/tracklist-tag-association.service';
import { TracklistStatusEnum } from '../../../../../../../tracklists/tracklist/models/enums/tracklist-status.enum';
import { TracklistTagType } from '../../../../../../../tags/tracklist-tag/models/tracklist-tag-type.enum';
import { TracklistTagLightResponseDto } from '../../../../../../../tags/tracklist-tag/models/response/tracklist-tag-light-response.dto';
import {
    createSeriesMedia,
    createSeriesSeason,
    createSeriesTracklist,
    createSeriesEpisode,
    createEpisodeSighting,
} from '../../../../../../testing/media-detail.fixtures';
import { MediaDetailTvSeriesTracklistsTabComponent } from './media-detail-tv-series-tracklists-tab.component';

describe('MediaDetailTvSeriesTracklistsTabComponent', () => {
    let component: MediaDetailTvSeriesTracklistsTabComponent;
    let state: MediaDetailStateService;
    let forms: MockedObject<Pick<TracklistFormDialogService, 'open'>>;
    let selections: MockedObject<Pick<TracklistSelectionService, 'get' | 'set'>>;
    let dialogs: MockedObject<Pick<DialogService, 'open'>>;
    let tracklists: MockedObject<Pick<TracklistService, 'getTracklist'>>;
    let associations: MockedObject<Pick<TracklistTagAssociationService, 'addTagsToTracklist' | 'removeTagsFromTracklist'>>;
    let mediaApi: MockedObject<Pick<MediaDetailService, 'getMedia'>>;
    let closed: Subject<unknown>;
    let ref: DynamicDialogRef;

    const tag = (id: number): TracklistTagLightResponseDto => ({
        id,
        tagName: `Tag ${id}`,
        tracklistCounter: 0,
        slug: `tag-${id}`,
        tracklistTagType: TracklistTagType.GENRE,
        color: '#fff',
        description: null,
        isSpoiler: false,
        isAdult: false,
        createdAt: '2026-10-01 19:00:00',
        updatedAt: null,
    });

    beforeEach(() => {
        forms = {
            open: vi.fn().mockName('TracklistFormDialogService.open'),
        };
        selections = {
            get: vi.fn().mockName('TracklistSelectionService.get'),
            set: vi.fn().mockName('TracklistSelectionService.set'),
        };
        selections.get.mockReturnValue(null);
        dialogs = {
            open: vi.fn().mockName('DialogService.open'),
        };
        tracklists = {
            getTracklist: vi.fn().mockName('TracklistService.getTracklist'),
        };
        associations = {
            addTagsToTracklist: vi
                .fn()
                .mockName('TracklistTagAssociationService.addTagsToTracklist'),
            removeTagsFromTracklist: vi
                .fn()
                .mockName(
                    'TracklistTagAssociationService.removeTagsFromTracklist',
                ),
        };
        mediaApi = {
            getMedia: vi.fn().mockName('MediaDetailService.getMedia'),
        };
        closed = new Subject();
        ref = new DynamicDialogRef();
        vi.spyOn(ref, 'destroy');
        ref.onClose = closed.asObservable();
        dialogs.open.mockReturnValue(ref);
        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(),
                ConfirmationService,
                MediaDetailStateService,
                { provide: TracklistFormDialogService, useValue: forms },
                { provide: TracklistSelectionService, useValue: selections },
                { provide: DialogService, useValue: dialogs },
                { provide: TracklistService, useValue: tracklists },
                {
                    provide: TracklistTagAssociationService,
                    useValue: associations,
                },
                { provide: MediaDetailService, useValue: mediaApi },
                {
                    provide: MessageService,
                    useValue: {
                        add: vi.fn().mockName('MessageService.add'),
                    },
                },
            ],
        });
        state = TestBed.inject(MediaDetailStateService);
        component = TestBed.runInInjectionContext(
            () => new MediaDetailTvSeriesTracklistsTabComponent(),
        );
    });

    function load(
        tracklists = [createSeriesTracklist()],
        seasons = [createSeriesSeason()],
    ): void {
        const data = createSeriesMedia(tracklists, seasons);
        state.setMedia(data);
        component.mediaData = data;
    }
    function renderUpdatedInput(): void {
        component.mediaData = state.mediaData()!;
    }

    it('keeps sightings and planned lists visible when their catalog entries are missing', () => {
        const sighting = createEpisodeSighting();
        const watched = createSeriesTracklist(
            {},
            { tracklistEpisodes: [sighting] },
        );
        const planned = createSeriesTracklist(
            {
                id: 43,
                status: TracklistStatusEnum.PLAN_TO_WATCH,
                tags: [tag(1)],
            },
            {
                season: {
                    ...watched.tracklistSeason!.season,
                    id: 21,
                    seasonNumber: 2,
                },
            },
        );
        load([watched, planned], [createSeriesSeason({ episodes: [] })]);

        expect(component.panels().length).toBe(1);
        expect(component.panels()[0].episodes).toEqual([]);
        expect(component.unavailableTracklistEntries()).toEqual([
            {
                tracklist: watched,
                seasonNumber: 0,
                seasonMissing: false,
                sightings: [sighting],
            },
            {
                tracklist: planned,
                seasonNumber: 2,
                seasonMissing: true,
                sightings: [],
            },
        ]);
    });

    it('sorts seasons and episodes and groups tracklists using the real season ID', () => {
        // Arrange
        const second = createSeriesSeason({ id: 21, seasonNumber: 1 });
        const secondTracklist = createSeriesTracklist(
            { id: 43 },
            {
                season: {
                    id: 21,
                    seasonNumber: 1,
                    createdAt: '2026-10-01 19:00:00',
                    updatedAt: null,
                },
            },
        );
        load(
            [secondTracklist, createSeriesTracklist()],
            [second, createSeriesSeason()],
        );

        // Act
        const panels = component.panels();

        // Assert
        expect(panels.map((panel) => panel.season.seasonNumber)).toEqual([
            0, 1,
        ]);
        expect(panels[0].tracklist?.id).toBe(42);
        expect(panels[1].tracklist?.id).toBe(43);
        expect(
            panels[0].episodes.map((row) => row.episode.episodeNumber),
        ).toEqual([1, 2, 3]);
    });

    it('restores a stored selection only when it belongs to that season', () => {
        // Arrange
        selections.get.mockReturnValueOnce(43).mockReturnValueOnce(999);
        load([createSeriesTracklist(), createSeriesTracklist({ id: 43 })]);
        const otherTracklist = createSeriesTracklist(
            { id: 44 },
            {
                season: {
                    id: 30,
                    seasonNumber: 1,
                    createdAt: '2026-10-01 19:00:00',
                    updatedAt: null,
                },
            },
        );

        // Act
        const restored = component.panels()[0].tracklist?.id;
        component.mediaData = createSeriesMedia(
            [otherTracklist],
            [createSeriesSeason({ id: 30 })],
        );

        // Assert
        expect(restored).toBe(43);
        expect(component.panels()[0].tracklist?.id).toBe(44);
    });

    it('keeps per-season selections when switching accordion panels', () => {
        // Arrange
        load(
            [createSeriesTracklist(), createSeriesTracklist({ id: 43 })],
            [
                createSeriesSeason(),
                createSeriesSeason({ id: 21, seasonNumber: 1 }),
            ],
        );

        // Act
        component.onSeasonChange(20);
        component.selectTracklist(20, 43);
        component.onSeasonChange(21);
        component.onSeasonChange(20);

        // Assert
        expect(component.activeSeasonId()).toBe(20);
        expect(component.panels()[0].tracklist?.id).toBe(43);
        expect(selections.set).toHaveBeenCalledWith(11, 20, 43);
        expect(mediaApi.getMedia).not.toHaveBeenCalled();
    });

    it('creates a season tracklist through the new dialog and selects it without collapsing', () => {
        // Arrange
        load();
        component.onSeasonChange(20);
        const saved = createSeriesTracklist({
            id: 43,
            tracklistName: 'New viewing',
        });
        forms.open.mockReturnValue(of({ action: 'saved', tracklist: saved }));

        // Act
        component.createTracklist(20);
        renderUpdatedInput();

        // Assert
        expect(forms.open).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({
                mode: 'create',
                mediaType: 'tv',
                season: expect.objectContaining({ id: 20, seasonNumber: 0 }),
            }),
        );
        expect(component.activeSeasonId()).toBe(20);
        expect(component.panels()[0].tracklist?.id).toBe(43);
        expect(state.mediaData()?.tracklists.length).toBe(2);
        expect(mediaApi.getMedia).not.toHaveBeenCalled();
    });

    it('edits a tracklist locally while keeping its panel and selection', () => {
        // Arrange
        const original = createSeriesTracklist();
        load([original]);
        component.onSeasonChange(20);
        const saved = { ...original, tracklistName: 'Updated', comment: null };
        forms.open.mockReturnValue(of({ action: 'saved', tracklist: saved }));

        // Act
        component.editTracklist(original);
        renderUpdatedInput();

        // Assert
        expect(forms.open).toHaveBeenCalledExactlyOnceWith({
            mode: 'edit',
            tracklist: original,
        });
        expect(component.activeSeasonId()).toBe(20);
        expect(component.panels()[0].tracklist).toBe(saved);
        expect(mediaApi.getMedia).not.toHaveBeenCalled();
    });

    for (const keepAnother of [true, false]) {
        it(`keeps the panel open after deleting its selected tracklist (${keepAnother ? 'fallback selection' : 'empty season'})`, () => {
            // Arrange
            const original = createSeriesTracklist();
            load(
                keepAnother
                    ? [original, createSeriesTracklist({ id: 43 })]
                    : [original],
            );
            component.onSeasonChange(20);
            forms.open.mockReturnValue(
                of({ action: 'deleted', tracklistId: 42 }),
            );

            // Act
            component.editTracklist(original);
            renderUpdatedInput();

            // Assert
            expect(component.activeSeasonId()).toBe(20);
            expect(component.panels()[0].tracklist?.id ?? null).toBe(
                keepAnother ? 43 : null,
            );
            expect(selections.set).toHaveBeenCalledWith(
                11,
                20,
                keepAnother ? 43 : null,
            );
            expect(mediaApi.getMedia).not.toHaveBeenCalled();
        });
    }

    it('does not change data or selection after cancellation', () => {
        // Arrange
        load();
        const original = state.mediaData();
        forms.open.mockReturnValue(of(undefined));

        // Act
        component.createTracklist(20);

        // Assert
        expect(state.mediaData()).toBe(original);
        expect(selections.set).not.toHaveBeenCalled();
    });

    it('filters an inclusive episode range and keeps relative and original numbering', () => {
        // Arrange
        load([
            createSeriesTracklist(
                {},
                { startEpisodeNumber: 2, endEpisodeNumber: 3 },
            ),
        ]);

        // Act
        const filtered = component.panels()[0].episodes;
        component.toggleEpisodeFilter(20);
        const all = component.panels()[0].episodes;

        // Assert
        expect(filtered.map((row) => row.episode.episodeNumber)).toEqual([
            2, 3,
        ]);
        expect(filtered[0].title).toBe('E01 (E02): Episode 2');
        expect(all.map((row) => row.episode.episodeNumber)).toEqual([1, 2, 3]);
    });

    it('passes the actual tracklist season ID when tracking an episode and updates locally', () => {
        // Arrange
        const tracklist = createSeriesTracklist();
        load([tracklist]);
        component.onSeasonChange(20);
        const sighting = createEpisodeSighting();

        // Act
        component.trackEpisode(tracklist, createSeriesEpisode());
        closed.next({ action: 'saved', episode: sighting });
        renderUpdatedInput();

        // Assert
        expect(dialogs.open).toHaveBeenCalledWith(
            expect.any(Function),
            expect.objectContaining({
                data: expect.objectContaining({
                    tracklistId: 42,
                    tracklistSeasonId: 50,
                }),
            }),
        );
        expect(component.panels()[0].episodes[0].sighting).toEqual(sighting);
        expect(component.activeSeasonId()).toBe(20);
        expect(mediaApi.getMedia).not.toHaveBeenCalled();
    });

    it('edits an existing sighting without a date and removes it locally after deletion', () => {
        // Arrange
        const sighting = createEpisodeSighting();
        const tracklist = createSeriesTracklist(
            {},
            { tracklistEpisodes: [sighting] },
        );
        const data = createSeriesMedia([tracklist]);
        data.media.adult = true;
        state.setMedia(data);
        component.mediaData = data;

        // Act
        component.trackEpisode(tracklist, createSeriesEpisode());
        closed.next({ action: 'deleted', tracklistEpisodeId: 70 });
        renderUpdatedInput();

        // Assert
        expect(dialogs.open).toHaveBeenCalledWith(
            expect.any(Function),
            expect.objectContaining({
                data: expect.objectContaining({ sighting, mediaAdult: true }),
            }),
        );
        expect(component.panels()[0].episodes[0].sighting).toBeUndefined();
        expect(mediaApi.getMedia).not.toHaveBeenCalled();
    });

    it('rejects an episode from another season', () => {
        // Arrange
        const tracklist = createSeriesTracklist();
        load([tracklist]);

        // Act
        component.trackEpisode(tracklist, createSeriesEpisode(999, 1));

        // Assert
        expect(dialogs.open).not.toHaveBeenCalled();
    });

    it('copies only the current season tags to a new template', () => {
        const original = createSeriesTracklist({ tags: [tag(1)] });
        load([original]);
        component.panels()[0].tagMenu.find(item => item.label === 'Als Vorlage speichern')!.command?.({});
        expect(dialogs.open.mock.calls[0][1]!.data).toEqual({ tags: original.tags, templateMode: true });
        closed.next(true);
        expect(tracklists.getTracklist).not.toHaveBeenCalled();
        expect(associations.addTagsToTracklist).not.toHaveBeenCalled();
    });

    it('links selected tags and refreshes only that tracklist', () => {
        // Arrange
        const original = createSeriesTracklist({ tags: [tag(1)] });
        load([original]);
        const saved = { ...original, tags: [tag(1), tag(2), tag(3)] };
        associations.addTagsToTracklist.mockReturnValue(of(undefined));
        tracklists.getTracklist.mockReturnValue(of(saved));

        // Act
        component.manageTags(original);
        (dialogs.open.mock.calls[0][1]!.data as AssignmentData).save({ added: [2, 3], removed: [] }).subscribe({ complete: () => closed.next(true) });
        renderUpdatedInput();

        // Assert
        expect(associations.addTagsToTracklist).toHaveBeenCalledExactlyOnceWith(
            42,
            [2, 3],
        );
        expect(tracklists.getTracklist).toHaveBeenCalledExactlyOnceWith(42);
        expect(component.panels()[0].tracklist?.tags.length).toBe(3);
        expect(mediaApi.getMedia).not.toHaveBeenCalled();
    });

    it('unlinks only the chosen tags', () => {
        // Arrange
        const original = createSeriesTracklist({ tags: [tag(1), tag(2)] });
        load([original]);
        associations.removeTagsFromTracklist.mockReturnValue(of(undefined));
        tracklists.getTracklist.mockReturnValue(
            of({ ...original, tags: [tag(1)] }),
        );

        // Act
        component.manageTags(original);
        (dialogs.open.mock.calls[0][1]!.data as AssignmentData).save({ added: [], removed: [2] }).subscribe({ complete: () => closed.next(true) });

        // Assert
        expect(associations.removeTagsFromTracklist).toHaveBeenCalledExactlyOnceWith(
            42,
            [2],
        );
        expect(state.mediaData()?.tracklists[0].tags).toEqual([tag(1)]);
    });

    it('prefills a new tag with the selected tracklist and updates after creation', () => {
        // Arrange
        const original = createSeriesTracklist();
        load([original]);
        tracklists.getTracklist.mockReturnValue(
            of({ ...original, tags: [tag(2)] }),
        );

        // Act
        component.createTag(original);
        closed.next(tag(2));

        // Assert
        expect(dialogs.open).toHaveBeenCalledWith(
            expect.any(Function),
            expect.objectContaining({ data: { prefill: { tracklistId: 42 } } }),
        );
        expect(state.mediaData()?.tracklists[0].tags).toEqual([tag(2)]);
        expect(mediaApi.getMedia).not.toHaveBeenCalled();
    });

    it('allows refreshing a tracklist after a failed tag refresh without repeating the mutation', () => {
        // Arrange
        const original = createSeriesTracklist();
        load([original]);
        associations.addTagsToTracklist.mockReturnValue(of(undefined));
        tracklists.getTracklist
            .mockReturnValueOnce(throwError(() => new Error('Failed')))
            .mockReturnValueOnce(of({ ...original, tags: [tag(2)] }));

        // Act
        component.manageTags(original);
        (dialogs.open.mock.calls[0][1]!.data as AssignmentData).save({ added: [2], removed: [] }).subscribe({ complete: () => closed.next(true) });
        const error = component.tagError();
        component.refreshTracklist(42);

        // Assert
        expect(error).toBeTruthy();
        expect(component.tagBusy()).toBe(false);
        expect(component.tagError()).toBeNull();
        expect(associations.addTagsToTracklist).toHaveBeenCalledTimes(1);
        expect(tracklists.getTracklist).toHaveBeenCalledTimes(2);
    });

    it('opens the reusable tag table dialog with the selected tracklist tags', () => {
        // Arrange
        const tracklist = createSeriesTracklist({ tags: [tag(1), tag(2)] });

        // Act
        component.openTagTable(tracklist);

        // Assert
        expect(dialogs.open).toHaveBeenCalledWith(
            expect.any(Function),
            expect.objectContaining({
                data: { tags: tracklist.tags },
                header: 'Tracklisten-Tags',
            }),
        );
    });

    it('isolates image errors to the affected season', () => {
        // Arrange
        load([], [createSeriesSeason(), createSeriesSeason({ id: 21 })]);

        // Act
        component.markPosterError(20);

        // Assert
        expect(component.posterErrors().has(20)).toBe(true);
        expect(component.posterErrors().has(21)).toBe(false);
    });

    it('destroys auxiliary dialogs when leaving the tab', () => {
        // Arrange
        load();
        component.trackEpisode(createSeriesTracklist(), createSeriesEpisode());

        // Act
        TestBed.resetTestingModule();

        // Assert
        expect(ref.destroy).toHaveBeenCalledTimes(1);
    });
});
