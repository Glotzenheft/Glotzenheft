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
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { MessageService } from '@openng/optimus-ui/api';
import { EMPTY, of, Subject, throwError } from 'rxjs';
import { MediaResponse } from '../../models/response/media-response.dto';
import { MediaDetailStateService } from '../../services/media-detail-state.service';
import { MediaDetailService } from '../../services/media-detail.service';
import { createMediaDetailResponse } from '../../testing/media-detail.fixtures';
import { MediaDetailComponent } from './media-detail.component';

describe('MediaDetailComponent loading', () => {
    let api: MockedObject<Pick<MediaDetailService, 'getMedia'>>;
    let state: MediaDetailStateService;
    let component: MediaDetailComponent;
    let messageService: MockedObject<Pick<MessageService, 'add'>>;

    afterEach(() => vi.restoreAllMocks());

    beforeEach(() => {
        api = {
            getMedia: vi.fn().mockName('MediaDetailService.getMedia'),
        };
        messageService = {
            add: vi.fn().mockName('MessageService.add'),
        };
        TestBed.configureTestingModule({
            providers: [
                MediaDetailStateService,
                { provide: MediaDetailService, useValue: api },
                {
                    provide: Router,
                    useValue: {
                        navigate: vi.fn().mockName('Router.navigate'),
                        events: EMPTY,
                    },
                },
                {
                    provide: ActivatedRoute,
                    useValue: { snapshot: { firstChild: null } },
                },
                { provide: MessageService, useValue: messageService },
            ],
        });
        state = TestBed.inject(MediaDetailStateService);
        component = TestBed.runInInjectionContext(
            () => new MediaDetailComponent(),
        );
        component.mediaId = '10';
        component.mediaTypeUrlParam = 'movie';
    });

    it.each([
        [0.9, 'Kaum beachtet'],
        [1, 'Unter dem Radar'],
        [5, 'Eher unbekannt'],
        [15, 'Gut bekannt'],
        [30, 'Beliebt'],
        [60, 'Hoch im Kurs'],
        [100, 'Sehr beliebt'],
        [250, 'Heiß begehrt'],
        [500, 'Im Trend'],
        [1000, 'Trendspitze'],
    ] as const)('labels a popularity score of %s as %s', (score, label) => {
        expect(component['getPopularityLabel'](score)).toBe(label);
    });

    it('loads the medium using the bound route inputs', () => {
        // Arrange
        const data = createMediaDetailResponse();
        api.getMedia.mockReturnValue(of(data));

        // Act
        component.ngOnChanges();

        // Assert
        expect(api.getMedia).toHaveBeenCalledExactlyOnceWith('movie', 10);
        expect(state.mediaData()).toBe(data);
        expect(state.isLoading()).toBe(false);
    });

    it('cancels the previous request and ignores its late answer when switching media', () => {
        // Arrange
        const previous = new Subject<MediaResponse>();
        const current = new Subject<MediaResponse>();
        api.getMedia.mockReturnValueOnce(previous).mockReturnValueOnce(current);
        const next = createMediaDetailResponse([], { id: 20 });

        // Act
        component.ngOnChanges();
        component.mediaId = '20';
        component.ngOnChanges();
        const oldRequestHasObservers = previous.observed;
        current.next(next);
        previous.next(createMediaDetailResponse());

        // Assert
        expect(oldRequestHasObservers).toBe(false);
        expect(state.mediaData()).toBe(next);
        expect(vi.mocked(api.getMedia).mock.calls).toEqual([
            ['movie', 10],
            ['movie', 20],
        ]);
    });

    it('shows a load error and lets the user retry', () => {
        // Arrange
        const data = createMediaDetailResponse();
        api.getMedia
            .mockReturnValueOnce(
                throwError(() => new HttpErrorResponse({ status: 500 })),
            )
            .mockReturnValueOnce(of(data));

        // Act
        component.ngOnChanges();
        const failure = state.viewState();
        component.loadMedia();

        // Assert
        expect(failure.loading).toBe(false);
        expect(failure.error).toBeTruthy();
        expect(state.mediaData()).toBe(data);
        expect(state.viewState().error).toBeNull();
    });

    it('copies the displayed title to the clipboard', async () => {
        // Arrange
        const writeText = vi.fn().mockName('writeText').mockResolvedValue(undefined);
        vi.spyOn(navigator, 'clipboard', 'get').mockReturnValue({
            writeText,
        } as unknown as Clipboard);

        // Act
        await component.copyTitle('  Der Pate  ');

        // Assert
        expect(writeText).toHaveBeenCalledExactlyOnceWith('Der Pate');
        expect(component.isTitleCopied()).toBe(true);
        expect(messageService.add).toHaveBeenCalledWith(
            expect.objectContaining({ severity: 'success' }),
        );
    });

    it('falls back to execCommand when the clipboard API fails', async () => {
        // Arrange
        let denyClipboardAccess!: (reason: Error) => void;
        const pendingWrite = new Promise<void>((_, reject) => {
            denyClipboardAccess = reject;
        });
        const writeText = vi
            .fn()
            .mockName('writeText')
            .mockReturnValue(pendingWrite);
        vi.spyOn(navigator, 'clipboard', 'get').mockReturnValue({
            writeText,
        } as unknown as Clipboard);
        const execCommand = vi
            .spyOn(document, 'execCommand')
            .mockReturnValue(true);

        // Act
        const copy = component.copyTitle('The Godfather');
        denyClipboardAccess(new Error('denied'));
        await copy;

        // Assert
        expect(writeText).toHaveBeenCalledExactlyOnceWith('The Godfather');
        expect(execCommand).toHaveBeenCalledExactlyOnceWith('copy');
        expect(component.isTitleCopied()).toBe(true);
    });

    for (const id of ['0', '-1', 'abc', '1.5']) {
        it(`rejects invalid route ID ${id} without requesting media`, () => {
            // Arrange
            component.mediaId = id;

            // Act
            component.ngOnChanges();

            // Assert
            expect(api.getMedia).not.toHaveBeenCalled();
            expect(state.viewState().error).toContain('ungültig');
            expect(state.isLoading()).toBe(false);
        });
    }
});
