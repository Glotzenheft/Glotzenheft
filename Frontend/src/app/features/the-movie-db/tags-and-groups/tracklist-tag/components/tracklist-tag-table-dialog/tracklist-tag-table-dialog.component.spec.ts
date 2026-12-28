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
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from '@openng/optimus-ui/api';
import {
    DynamicDialogConfig,
    DynamicDialogRef,
} from '@openng/optimus-ui/dynamicdialog';
import { TracklistTagLightResponseDto } from '../../models/response/tracklist-tag-light-response.dto';
import { TracklistTagType } from '../../models/tracklist-tag-type.enum';
import { TracklistTagTableDialogComponent } from './tracklist-tag-table-dialog.component';

describe('TracklistTagTableDialogComponent', () => {
    let component: TracklistTagTableDialogComponent;
    let messageService: MockedObject<Pick<MessageService, 'add'>>;
    let dialogRef: MockedObject<Pick<DynamicDialogRef, 'close'>>;

    const tags: TracklistTagLightResponseDto[] = [
        {
            id: 1,
            tagName: 'Drama',
            tracklistCounter: 1,
            slug: 'drama',
            tracklistTagType: TracklistTagType.GENRE,
            color: '#ffffff',
            description: null,
            isSpoiler: false,
            isAdult: false,
            createdAt: '2026-10-01 19:00:00',
            updatedAt: null,
        },
        {
            id: 2,
            tagName: 'Mystery',
            tracklistCounter: 1,
            slug: 'mystery',
            tracklistTagType: TracklistTagType.GENRE,
            color: '#000000',
            description: null,
            isSpoiler: false,
            isAdult: false,
            createdAt: '2026-10-01 19:00:00',
            updatedAt: null,
        },
        {
            id: 3,
            tagName: 'Mind-Bending',
            tracklistCounter: 1,
            slug: 'mind-bending',
            tracklistTagType: TracklistTagType.THEME,
            color: null,
            description: null,
            isSpoiler: false,
            isAdult: false,
            createdAt: '2026-10-01 19:00:00',
            updatedAt: null,
        },
    ];

    afterEach(() => vi.restoreAllMocks());

    beforeEach(() => {
        messageService = {
            add: vi.fn().mockName('MessageService.add'),
        };
        dialogRef = {
            close: vi.fn().mockName('DynamicDialogRef.close'),
        };
        TestBed.configureTestingModule({
            providers: [
                provideRouter([]),
                { provide: DynamicDialogConfig, useValue: { data: { tags } } },
                { provide: DynamicDialogRef, useValue: dialogRef },
                { provide: MessageService, useValue: messageService },
            ],
        });
        component = TestBed.runInInjectionContext(
            () => new TracklistTagTableDialogComponent(),
        );
    });

    it('renders the tag color as a glass gradient on each link', () => {
        const fixture = TestBed.createComponent(TracklistTagTableDialogComponent);
        fixture.detectChanges();
        const links = Array.from(fixture.nativeElement.querySelectorAll('.category-tags a')) as HTMLElement[];
        expect(links).toHaveLength(tags.length);
        for (const tag of tags) {
            const link = links.find(element => element.textContent?.trim() === tag.tagName)!;
            expect(link.style.getPropertyValue('--tag-color')).toBe(tag.color ?? '');
            expect(getComputedStyle(link).backgroundImage).toContain('linear-gradient(115deg');
        }
    });

    it('groups the provided tags by category', () => {
        const genre = component
            .categories()
            .find((category) => category.value === TracklistTagType.GENRE);
        const theme = component
            .categories()
            .find((category) => category.value === TracklistTagType.THEME);

        expect(genre?.tags).toEqual(tags.slice(0, 2));
        expect(theme?.tags).toEqual([tags[2]]);
    });

    it('copies all IDs from the requested category', async () => {
        const writeText = vi.fn().mockName('writeText').mockResolvedValue(undefined);
        vi.spyOn(navigator, 'clipboard', 'get').mockReturnValue({
            writeText,
        } as unknown as Clipboard);

        await component.copyTagIds(tags);

        expect(writeText).toHaveBeenCalledExactlyOnceWith('1,2,3');
        expect(messageService.add).toHaveBeenCalledWith(
            expect.objectContaining({ severity: 'success' }),
        );
    });

    it('closes when a tag is selected', () => {
        component.close();

        expect(dialogRef.close).toHaveBeenCalledExactlyOnceWith();
    });
});
