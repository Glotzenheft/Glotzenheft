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
import { TracklistTagAssociationService } from '../../../../tags-and-groups/tracklist-tag/services/tracklist-tag-association.service';
import { TracklistTagLightResponseDto } from '../../../../tags-and-groups/tracklist-tag/models/response/tracklist-tag-light-response.dto';
import { TracklistService } from '../../services/tracklist.service';
import { TracklistTagFormDialogComponent } from '../../../../tags-and-groups/tracklist-tag/components/tracklist-tag-form-dialog/tracklist-tag-form-dialog.component';
import { TracklistTagUnlinkDialogComponent } from '../../../../tags-and-groups/tracklist-tag/components/tracklist-tag-unlink-dialog/tracklist-tag-unlink-dialog.component';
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
    let closed: Subject<TracklistTagLightResponseDto[]>;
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
        closed = new Subject<TracklistTagLightResponseDto[]>();
        ref = new DynamicDialogRef();
        vi.spyOn(ref, 'destroy');
        ref.onClose = closed;
        dialogs.open.mockReturnValue(ref);
        TestBed.configureTestingModule({
            providers: [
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
        component.tracklist = createTracklistResponse();
        component.media = createMediaDetailResponse([], {
            posterPath: '/media.jpg',
        }).media;
    });

    it('keeps the menu model stable between change detection passes', () => {
        component.ngOnChanges();
        expect(component.tagActions).toBe(component.tagActions);
    });

    it('opens the creation dialog from the split button menu', () => {
        component.ngOnChanges();
        component.tagActions[0].command?.({});
        expect(dialogs.open).toHaveBeenCalledWith(
            TracklistTagFormDialogComponent,
            expect.objectContaining({
                data: { prefill: { tracklistId: 42 } },
            }),
        );
    });

    it('opens the unlink dialog and updates its disabled state', () => {
        component.ngOnChanges();
        expect(component.tagActions[1].disabled).toBe(true);
        component.tracklist = createTracklistResponse({
            tags: [{ id: 8 } as TracklistTagLightResponseDto],
        });
        component.ngOnChanges();
        expect(component.tagActions[1].disabled).toBe(false);
        component.tagActions[1].command?.({});
        expect(dialogs.open).toHaveBeenCalledWith(
            TracklistTagUnlinkDialogComponent,
            expect.objectContaining({
                data: { tags: component.tracklist.tags },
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
        component.tracklist.customPosterPath = '/custom.jpg';
        expect(component.posterPath).toBe('/custom.jpg');
        component.tracklist.customPosterPath = null;
        expect(component.posterPath).toBe('/media.jpg');
        expect(component.imageUrl()).not.toContain('//media.jpg');
    });

    it('adds selected tags and emits the refreshed tracklist', () => {
        const updated = createTracklistResponse();
        const emitted = vi
            .spyOn(component.updated, 'emit')
            .mockReturnValue(undefined);
        associations.addTagsToTracklist.mockReturnValue(of(undefined));
        api.getTracklist.mockReturnValue(of(updated));
        component.linkTags();
        closed.next([{ id: 8 } as TracklistTagLightResponseDto]);
        expect(associations.addTagsToTracklist).toHaveBeenCalledExactlyOnceWith(42, [8]);
        expect(api.getTracklist).toHaveBeenCalledExactlyOnceWith(42);
        expect(emitted).toHaveBeenCalledExactlyOnceWith(updated);
        expect(component.busy()).toBe(false);
    });

    it('does not mutate tags after cancellation', () => {
        component.linkTags();
        closed.next([]);
        expect(associations.addTagsToTracklist).not.toHaveBeenCalled();
        expect(api.getTracklist).not.toHaveBeenCalled();
    });

    it('only removes the selected associations', () => {
        component.tracklist.tags = [
            { id: 8 },
            { id: 9 },
        ] as TracklistTagLightResponseDto[];
        associations.removeTagsFromTracklist.mockReturnValue(of(undefined));
        api.getTracklist.mockReturnValue(of(createTracklistResponse()));
        component.unlinkTags();
        closed.next([{ id: 8 } as TracklistTagLightResponseDto]);
        expect(associations.removeTagsFromTracklist).toHaveBeenCalledExactlyOnceWith(
            42,
            [8],
        );
    });

    it('allows reloading after a tag request fails', () => {
        associations.addTagsToTracklist.mockReturnValue(
            throwError(() => new Error('Failed')),
        );
        component.linkTags();
        closed.next([{ id: 8 } as TracklistTagLightResponseDto]);
        expect(component.error()).toBeTruthy();
        expect(component.busy()).toBe(false);
        api.getTracklist.mockReturnValue(of(createTracklistResponse()));
        component.refresh();
        expect(component.error()).toBeNull();
        expect(api.getTracklist).toHaveBeenCalledExactlyOnceWith(42);
    });

    it('destroys open dialogs and stops observing when the card is destroyed', () => {
        component.linkTags();
        TestBed.resetTestingModule();
        expect(ref.destroy).toHaveBeenCalled();
        expect(closed.observed).toBe(false);
    });
});
