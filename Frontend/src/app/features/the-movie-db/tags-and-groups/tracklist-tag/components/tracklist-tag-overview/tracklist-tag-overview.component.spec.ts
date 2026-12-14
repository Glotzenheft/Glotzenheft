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

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { TracklistTagOverviewComponent } from './tracklist-tag-overview.component';
import { TracklistTagService } from '../../services/tracklist-tag.service';
import { TracklistTagType } from '../../models/tracklist-tag-type.enum';

describe('TracklistTagOverviewComponent', () => {
    const { GENRE, FRANCHISE } = TracklistTagType;
    const tagsByType = Object.fromEntries(Object.values(TracklistTagType).map(type => [type, []]));
    const getTagOverview = vi.fn(() => of({
        total: 4,
        countsByType: { [FRANCHISE]: 3, [GENRE]: 1 },
        tagsByType: {
            ...tagsByType,
            [FRANCHISE]: [
                { id: 1, tracklistCounter: 20, tagName: 'Pokémon GO', isSpoiler: false, isAdult: false },
                { id: 4, tracklistCounter: 61, tagName: 'Star Wars', isSpoiler: false, isAdult: false },
                { id: 2, tracklistCounter: 60, tagName: 'Alien', isSpoiler: true, isAdult: true }
            ],
            [GENRE]: [{ id: 3, tracklistCounter: 0, tagName: 'Drama', isSpoiler: true, isAdult: false }]
        }
    }));

    let fixture: ComponentFixture<TracklistTagOverviewComponent>;
    let component: TracklistTagOverviewComponent;

    afterEach(() => vi.unstubAllGlobals());

    beforeEach(() => {
        const storage = new Map<string, string>();
        vi.stubGlobal('localStorage', {
            getItem: (key: string) => storage.get(key) ?? null,
            setItem: (key: string, value: string) => storage.set(key, value)
        });
        localStorage.setItem('token', 'header.' + btoa(JSON.stringify({ sub: 17 })) + '.signature');
        getTagOverview.mockClear();
        TestBed.configureTestingModule({
            imports: [TracklistTagOverviewComponent],
            providers: [provideRouter([]), { provide: TracklistTagService, useValue: { getTagOverview } }]
        });
        fixture = TestBed.createComponent(TracklistTagOverviewComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('matches accents, mixed case and arbitrary spaces locally', () => {
        component.search.set(' po KEMongo ');
        expect(component.groupedTags().flatMap(group => group.tags.map(tag => tag.id))).toEqual([1]);
        expect(getTagOverview).toHaveBeenCalledTimes(1);
    });

    it('counts all matches in the heading and expands only the preview', () => {
        component.selectedCategories.set([FRANCHISE]);
        component.previewLimit.set(2);
        fixture.detectChanges();
        const root = fixture.nativeElement as HTMLElement;
        const names = () => Array.from(root.querySelectorAll('.tag-name'), node => node.textContent);
        const toggle = () => root.querySelector<HTMLButtonElement>('.toggle-group')!.click();
        expect(root.querySelector('h2')?.textContent).toContain('(3)');
        expect(names()).toEqual(['Alien', 'Pokémon GO']);
        toggle();
        fixture.detectChanges();
        expect(names()).toEqual(['Alien', 'Pokémon GO', 'Star Wars']);
        toggle();
        component.descending.set(true);
        fixture.detectChanges();
        expect(names()).toEqual(['Star Wars', 'Pokémon GO']);
        component.search.set('alien');
        fixture.detectChanges();
        expect(root.querySelector('h2')?.textContent).toContain('(1)');
        expect(names()).toEqual(['Alien']);
        expect(root.querySelector('.toggle-group')).toBeNull();
    });

    it('adapts the two-row preview to the grid and keeps the desktop search on one line', async () => {
        const root = fixture.nativeElement as HTMLElement;
        const container = root.querySelector<HTMLElement>('.tag-overview-container')!;
        container.style.width = '320px';
        component.selectedCategories.set([FRANCHISE]);
        fixture.detectChanges();
        await vi.waitFor(() => expect(component.previewLimit()).toBe(2));
        container.style.width = '800px';
        await vi.waitFor(() => expect(component.previewLimit()).toBe(6));
        const toolbar = root.querySelector<HTMLElement>('.tag-toolbar')!;
        toolbar.querySelector<HTMLButtonElement>('.search-toggle')!.click();
        const input = toolbar.querySelector('input')!;
        expect(document.activeElement).toBe(input);
        expect(toolbar.scrollWidth).toBeLessThanOrEqual(toolbar.clientWidth);
        expect(getComputedStyle(toolbar).flexWrap).toBe('nowrap');
        input.value = 'alien';
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        expect(root.querySelector('h2')?.textContent).toContain('(1)');
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(component.search()).toBe('');
        expect(input.hidden).toBe(true);
    });

    it('restores multiple categories and sort order only for the same account', () => {
        component.selectedCategories.set([GENRE, FRANCHISE]);
        component.adult.set(false);
        component.spoiler.set(true);
        component.descending.set(true);
        component.search.set('Drama');
        fixture.detectChanges();
        fixture.destroy();

        fixture = TestBed.createComponent(TracklistTagOverviewComponent);
        fixture.detectChanges();
        const restored = fixture.componentInstance;
        expect(restored.search()).toBe('');
        expect(restored.adult()).toBe(false);
        expect(restored.spoiler()).toBe(true);
        expect(restored.descending()).toBe(true);
        restored.adult.set(null);
        restored.spoiler.set(null);
        expect(restored.groupedTags().map(group => group.type)).toEqual([GENRE, FRANCHISE]);

        localStorage.setItem('token', 'header.' + btoa(JSON.stringify({ sub: 18 })) + '.signature');
        const other = TestBed.createComponent(TracklistTagOverviewComponent).componentInstance;
        expect(other.hasFilters()).toBe(false);
        expect(other.descending()).toBe(false);
    });

    it('filters inclusive count bounds, sorts numerically and includes unused tags', () => {
        const ids = () => component.groupedTags().flatMap(group => group.tags.map(tag => tag.id));
        component.sortBy.set('count');
        component.minCount.set(20);
        component.maxCount.set(60);
        expect(ids()).toEqual([1, 2]);
        component.descending.set(true);
        expect(ids()).toEqual([2, 1]);
        component.maxCount.set(0);
        expect(component.invalidRange()).toBe(true);
        component.minCount.set(null);
        expect(ids()).toEqual([3]);
        component.resetFilters();
        expect(ids()).toEqual([3, 4, 2, 1]);
    });

    it('combines category and boolean filters and restores empty categories on reset', () => {
        component.spoiler.set(true);
        component.adult.set(false);
        expect(component.groupedTags().map(group => group.type)).toEqual([GENRE]);
        component.selectedCategories.set([FRANCHISE]);
        expect(component.groupedTags()).toEqual([]);
        component.resetFilters();
        expect(component.groupedTags()).toHaveLength(Object.values(TracklistTagType).length);
    });
});
