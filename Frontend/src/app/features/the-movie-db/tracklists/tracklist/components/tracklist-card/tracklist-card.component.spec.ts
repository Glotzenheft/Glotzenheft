import type { MockedObject } from 'vitest';
import { SplitButton } from '@openng/optimus-ui/splitbutton';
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

import { AssignmentData } from '../../../../tags/tracklist-tag/services/assignment-save';
import { TestBed } from '@angular/core/testing';
import {
    DialogService,
    DynamicDialogRef,
} from '@openng/optimus-ui/dynamicdialog';
import { of, Subject, throwError } from 'rxjs';
import {
    createMediaDetailResponse,
    createTracklistResponse,
} from '../../../../media/testing/media-detail.fixtures';
import { TracklistTagAssociationService } from '../../../../tags/tracklist-tag/services/tracklist-tag-association.service';
import { TracklistTagLightResponseDto } from '../../../../tags/tracklist-tag/models/response/tracklist-tag-light-response.dto';
import { TracklistService } from '../../services/tracklist.service';
import { TracklistTagFormDialogComponent } from '../../../../tags/tracklist-tag/components/tracklist-tag-form-dialog/tracklist-tag-form-dialog.component';
import { TracklistTagAssignmentDialogComponent } from '../../../../tags/tracklist-tag/components/tracklist-tag-assignment-dialog/tracklist-tag-assignment-dialog.component';
import { MovieTracklistCardPipe } from './movie-tracklist-card.pipe';
import { TracklistViewPreferences } from '../../../components/tracklist-view-preferences';
import { TracklistCardComponent } from './tracklist-card.component';

describe('TracklistCardComponent', () => {
    beforeEach(() => {
        vi.useFakeTimers({ advanceTimeDelta: 1, shouldAdvanceTime: true });
    });
    afterEach(() => {
        vi.useRealTimers();
    });
    let component: TracklistCardComponent;
    let dialogs: MockedObject<Pick<DialogService, 'open'>>;
    let api: MockedObject<Pick<TracklistService, 'getTracklist'>>;
    let associations: MockedObject<Pick<TracklistTagAssociationService, 'addTagsToTracklist' | 'removeTagsFromTracklist'>>;
    let closed: Subject<unknown>;
    let ref: DynamicDialogRef;

    beforeEach(() => {
        dialogs = {
            open: vi.fn().mockName('DialogService.open'),
        };
        api = {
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
        closed = new Subject<unknown>();
        ref = new DynamicDialogRef();
        vi.spyOn(ref, 'destroy');
        ref.onClose = closed;
        dialogs.open.mockReturnValue(ref);
        TestBed.configureTestingModule({
            providers: [
                TracklistViewPreferences,
                { provide: DialogService, useValue: dialogs },
                { provide: TracklistService, useValue: api },
                {
                    provide: TracklistTagAssociationService,
                    useValue: associations,
                },
            ],
        });
        component = TestBed.runInInjectionContext(
            () => new TracklistCardComponent(),
        );
        component.tracklist = new MovieTracklistCardPipe().transform(createTracklistResponse(), createMediaDetailResponse([], {
            posterPath: '/media.jpg',
        }).media);
    });

    it('keeps the menu model stable between change detection passes', () => {
        expect(component.tagActions).toBe(component.tagActions);
    });

    it('copies the movie selection to a template without editing the tracklist', () => {
        component.tagActions.find(item => item.label === 'Als Vorlage speichern')!.command?.({});
        expect(dialogs.open).toHaveBeenCalledWith(
            TracklistTagAssignmentDialogComponent,
            expect.objectContaining({ data: { tags: component.tracklist.tags, templateMode: true } }),
        );
        closed.next(true);
        expect(api.getTracklist).not.toHaveBeenCalled();
        expect(associations.addTagsToTracklist).not.toHaveBeenCalled();
    });

    it('opens the creation dialog from the split button menu', () => {
        component.tagActions[0].command?.({});
        expect(dialogs.open).toHaveBeenCalledWith(
            TracklistTagFormDialogComponent,
            expect.objectContaining({
                data: { prefill: { tracklistId: 42 } },
            }),
        );
    });

    it('passes the current tags to the assignment dialog', () => {
        component.tracklist = {...component.tracklist,
            tags: [{ id: 8 } as TracklistTagLightResponseDto],
        };
        component.manageTags();
        expect(dialogs.open).toHaveBeenCalledWith(
            TracklistTagAssignmentDialogComponent,
            expect.objectContaining({
                data: { tags: component.tracklist.tags, save: expect.any(Function) },
            }),
        );
    });

    it('places the menu above the button when there is no room below', async () => {
        const viewport = window.visualViewport;
        const bottom =
            (viewport?.offsetTop ?? 0) +
            (viewport?.height ?? window.innerHeight);
        const top = bottom - 50;
        const menu = document.createElement('div');
        document.body.appendChild(menu);
        Object.defineProperties(menu, {
            scrollHeight: { value: 90 },
            offsetWidth: { value: 180 },
        });
        const button = {
            menu: { container: menu },
            el: {
                nativeElement: {
                    getBoundingClientRect: () => ({
                        top,
                        bottom: bottom - 10,
                        left: 20,
                    }),
                },
            },
        } as unknown as SplitButton;
        component.positionTagMenu(button);
        await vi.advanceTimersByTimeAsync(0);
        menu.remove();
        expect(
            parseFloat(menu.style.getPropertyValue('--tracklist-menu-top')),
        ).toBe(top - 4 - 90 + window.scrollY);
    });

    it('places the menu below the button when there is enough room', async () => {
        const top = (window.visualViewport?.offsetTop ?? 0) + 10;
        const menu = document.createElement('div');
        document.body.appendChild(menu);
        Object.defineProperties(menu, {
            scrollHeight: { value: 50 },
            offsetWidth: { value: 180 },
        });
        const button = {
            menu: { container: menu },
            el: {
                nativeElement: {
                    getBoundingClientRect: () => ({
                        top,
                        bottom: top + 40,
                        left: 20,
                    }),
                },
            },
        } as unknown as SplitButton;
        component.positionTagMenu(button);
        await vi.advanceTimersByTimeAsync(0);
        menu.remove();
        expect(
            parseFloat(menu.style.getPropertyValue('--tracklist-menu-top')),
        ).toBe(top + 40 + 4 + window.scrollY);
    });

    it('positions a body overlay in document coordinates on a scrolled page without scrolling its focus target', async () => {
        vi.spyOn(window, 'scrollY', 'get').mockReturnValue(1200);
        vi.spyOn(window, 'scrollX', 'get').mockReturnValue(25);
        const viewport = window.visualViewport;
        const bottom =
            (viewport?.offsetTop ?? 0) +
            (viewport?.height ?? window.innerHeight);
        const top = bottom - 50;
        const menu = document.createElement('div');
        const list = document.createElement('ul');
        list.setAttribute('role', 'menu');
        list.tabIndex = 0;
        menu.appendChild(list);
        document.body.appendChild(menu);
        const focus = vi.spyOn(list, 'focus').mockReturnValue(undefined);
        Object.defineProperties(menu, {
            scrollHeight: { value: 90 },
            offsetWidth: { value: 180 },
        });
        const button = {
            menu: { container: menu },
            el: {
                nativeElement: {
                    getBoundingClientRect: () => ({
                        top,
                        bottom: bottom - 10,
                        left: 20,
                    }),
                },
            },
        } as unknown as SplitButton;
        component.positionTagMenu(button);
        expect(menu.style.visibility).toBe('hidden');
        await vi.advanceTimersByTimeAsync(0);
        menu.remove();
        expect(
            parseFloat(menu.style.getPropertyValue('--tracklist-menu-top')),
        ).toBe(top - 4 - 90 + 1200);
        expect(
            parseFloat(menu.style.getPropertyValue('--tracklist-menu-left')),
        ).toBeGreaterThanOrEqual(25 + 8);
        expect(menu.style.visibility).toBe('visible');
        expect(focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
    });

    it('prefers the custom poster and falls back to the media poster', () => {
        component.tracklist.tracklistCustomPosterPath = '/custom.jpg';
        expect(component.posterPath).toBe('/custom.jpg');
        component.tracklist.tracklistCustomPosterPath = null;
        expect(component.posterPath).toBe('/media.jpg');
        expect(component.imageUrl(component.posterPath)).not.toContain('//media.jpg');
    });

    it('prefers the selected poster and skips missing or failed images', () => {
        const preferences = TestBed.inject(TracklistViewPreferences);
        component.tracklist.mediaSeasonPosterPath = '/season.jpg';
        component.tracklist.tracklistCustomPosterPath = '  ';
        expect(component.posterPath).toBe('/season.jpg');
        component.tracklist.tracklistCustomPosterPath = '/custom.jpg';
        preferences.update({ poster: 'media' });
        expect(component.posterPath).toBe('/media.jpg');
        preferences.update({ poster: 'season' });
        expect(component.posterPath).toBe('/season.jpg');
        preferences.update({ poster: 'custom' });
        component.posterFailed('/custom.jpg');
        expect(component.posterPath).toBe('/season.jpg');
        component.posterFailed('/season.jpg');
        expect(component.posterPath).toBe('/media.jpg');
        component.posterFailed('/media.jpg');
        expect(component.posterPath).toBe('');
    });

    it('adds selected tags and emits the refreshed tracklist', () => {
        const updated = createTracklistResponse();
        const emitted = vi
            .spyOn(component.updated, 'emit')
            .mockReturnValue(undefined);
        associations.addTagsToTracklist.mockReturnValue(of(undefined));
        api.getTracklist.mockReturnValue(of(updated));
        component.manageTags();
        (dialogs.open.mock.calls[0][1]!.data as AssignmentData).save({ added: [8], removed: [] }).subscribe({ complete: () => closed.next(true) });
        expect(associations.addTagsToTracklist).toHaveBeenCalledExactlyOnceWith(42, [8]);
        expect(api.getTracklist).toHaveBeenCalledExactlyOnceWith(42);
        expect(emitted).toHaveBeenCalledExactlyOnceWith(updated);
        expect(component.busy()).toBe(false);
    });

    it('does not mutate tags after cancellation', () => {
        component.manageTags();
        closed.next(undefined);
        expect(associations.addTagsToTracklist).not.toHaveBeenCalled();
        expect(api.getTracklist).not.toHaveBeenCalled();
    });

    it('refreshes once after both tag requests complete', () => {
        associations.addTagsToTracklist.mockReturnValue(of(undefined));
        associations.removeTagsFromTracklist.mockReturnValue(of(undefined));
        api.getTracklist.mockReturnValue(of(createTracklistResponse()));
        component.manageTags();
        (dialogs.open.mock.calls[0][1]!.data as AssignmentData).save({ added: [9], removed: [8] }).subscribe({ complete: () => closed.next(true) });
        expect(associations.addTagsToTracklist).toHaveBeenCalledExactlyOnceWith(42, [9]);
        expect(associations.removeTagsFromTracklist).toHaveBeenCalledExactlyOnceWith(42, [8]);
        expect(api.getTracklist).toHaveBeenCalledExactlyOnceWith(42);
    });

    it('only removes the selected associations', () => {
        component.tracklist.tags = [
            { id: 8 },
            { id: 9 },
        ] as TracklistTagLightResponseDto[];
        associations.removeTagsFromTracklist.mockReturnValue(of(undefined));
        api.getTracklist.mockReturnValue(of(createTracklistResponse()));
        component.manageTags();
        (dialogs.open.mock.calls[0][1]!.data as AssignmentData).save({ added: [], removed: [8] }).subscribe({ complete: () => closed.next(true) });
        expect(associations.removeTagsFromTracklist).toHaveBeenCalledExactlyOnceWith(
            42,
            [8],
        );
    });

    it('allows reloading after a tag request fails', () => {
        associations.addTagsToTracklist.mockReturnValue(of(undefined));
        api.getTracklist.mockReturnValueOnce(throwError(() => new Error('Failed')));
        component.manageTags();
        (dialogs.open.mock.calls[0][1]!.data as AssignmentData).save({ added: [8], removed: [] }).subscribe({ complete: () => closed.next(true) });
        expect(component.error()).toBeTruthy();
        expect(component.busy()).toBe(false);
        api.getTracklist.mockReturnValue(of(createTracklistResponse()));
        component.refresh();
        expect(component.error()).toBeNull();
        expect(api.getTracklist).toHaveBeenCalledTimes(2);
    });

    it('destroys open dialogs and stops observing when the card is destroyed', () => {
        component.manageTags();
        TestBed.resetTestingModule();
        expect(ref.destroy).toHaveBeenCalled();
        expect(closed.observed).toBe(false);
    });
});
