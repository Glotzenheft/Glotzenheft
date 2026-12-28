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

import { SettingsService } from '../../../../../../core/settings/settings.service';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { provideOptimus } from '@openng/optimus-ui/config';
import { glassPreset } from '../../../../../../core/layout/glass-preset';
import { page } from 'vitest/browser';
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
                { id: 1, color: '#ffffff', tracklistCounter: 20, tagName: 'Pokémon GO', isSpoiler: false, isAdult: false },
                { id: 4, color: '#ff00bb', tracklistCounter: 61, tagName: 'Star Wars', isSpoiler: false, isAdult: false },
                { id: 2, color: '#000000', tracklistCounter: 60, tagName: 'Alien', isSpoiler: true, isAdult: true }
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
        localStorage.setItem('glotzenheft.account', String(17));
        getTagOverview.mockClear();
        TestBed.configureTestingModule({
            imports: [TracklistTagOverviewComponent],
            providers: [provideOptimus({ theme: { preset: glassPreset } }), provideRouter([]), { provide: TracklistTagService, useValue: { getTagOverview } }]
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

    it('counts matches across categories and restores the total when search and filters clear', () => {
        const toolbar: HTMLElement = fixture.nativeElement.querySelector('.tag-toolbar');
        const count = () => toolbar.querySelector('.tag-total')!.textContent.trim();
        expect(count()).toBe('4 Tags insgesamt');
        toolbar.querySelector<HTMLButtonElement>('.search-toggle')!.click();
        const input = toolbar.querySelector<HTMLInputElement>('.tag-search')!;
        input.value = 'a';
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        expect(count()).toBe('3 von 4 Tags');
        component.selectedCategories.set([FRANCHISE]);
        fixture.detectChanges();
        expect(count()).toBe('2 von 4 Tags');
        input.value = 'Drama';
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        expect(count()).toBe('0 von 4 Tags');
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        fixture.detectChanges();
        expect(count()).toBe('3 von 4 Tags');
        component.resetFilters();
        fixture.detectChanges();
        expect(count()).toBe('4 Tags insgesamt');
        expect(getTagOverview).toHaveBeenCalledTimes(1);
    });

    it('keeps spoiler names and link titles out of the DOM until individually revealed', () => {
        const root = fixture.nativeElement as HTMLElement;
        expect(root.textContent).not.toContain('Alien');
        expect(root.querySelector('[title="Alien"]')).toBeNull();
        expect(root.textContent).toContain('Pokémon GO');
        const buttons = root.querySelectorAll<HTMLButtonElement>('app-spoiler-placeholder button');
        expect(buttons.length).toBe(2);
        buttons[0].click();
        fixture.detectChanges();
        expect(root.querySelectorAll('app-spoiler-placeholder')).toHaveLength(1);
        expect(root.querySelectorAll('[title="Alien"], [title="Drama"]')).toHaveLength(1);
        const settings = TestBed.inject(SettingsService);
        settings.updateContent({ hideSpoilers: false, hideAdultTags: false });
        fixture.detectChanges();
        expect(root.querySelectorAll('[title="Alien"], [title="Drama"]')).toHaveLength(2);
        settings.updateContent({ hideSpoilers: true });
        fixture.detectChanges();
        expect(root.querySelectorAll('app-spoiler-placeholder')).toHaveLength(2);
    });

    it('uses one reveal action for both flags and keeps 18+ tags independent from search', () => {
        const settings = TestBed.inject(SettingsService);
        const root = fixture.nativeElement as HTMLElement;
        const buttons = () => Array.from(root.querySelectorAll<HTMLButtonElement>('app-spoiler-placeholder button'));
        expect(buttons().some(button => button.textContent.includes('18+-Spoiler anzeigen'))).toBe(true);
        settings.updateContent({ hideSpoilers: false, includeAdult: true });
        fixture.detectChanges();
        expect(buttons()).toHaveLength(1);
        expect(buttons()[0].textContent).toContain('18+-Tag anzeigen');
        expect(root.querySelector('[title="Alien"]')).toBeNull();
        expect(root.querySelector('[title="Drama"]')).toBeTruthy();
        buttons()[0].click();
        fixture.detectChanges();
        expect(root.querySelector('[title="Alien"]')).toBeTruthy();
        settings.updateContent({ hideSpoilers: true, hideAdultTags: false });
        fixture.detectChanges();
        expect(buttons()).toHaveLength(2);
        expect(root.querySelector('[title="Alien"]')).toBeNull();
    });

    it('counts all matches in the heading and expands only the preview', () => {
        TestBed.inject(SettingsService).updateContent({ hideSpoilers: false, hideAdultTags: false });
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
        component.setCountRange([0, 60]);
        component.sortBy.set('count');
        fixture.detectChanges();
        fixture.destroy();

        fixture = TestBed.createComponent(TracklistTagOverviewComponent);
        fixture.detectChanges();
        const restored = fixture.componentInstance;
        expect(restored.search()).toBe('');
        expect(restored.countRange()).toEqual([0, 60]);
        expect(restored.sortBy()).toBe('count');
        expect(restored.adult()).toBe(false);
        expect(restored.spoiler()).toBe(true);
        expect(restored.descending()).toBe(true);
        restored.adult.set(null);
        restored.spoiler.set(null);
        expect(restored.groupedTags().map(group => group.type)).toEqual([GENRE, FRANCHISE]);

        localStorage.setItem('glotzenheft.account', String(18));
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

    it('keeps the full scale while filtering and moves the slider into the mobile dialog', async () => {
        await page.viewport(1280, 800);
        const root = fixture.nativeElement as HTMLElement;
        const slider = root.querySelector<HTMLElement>('.desktop-range p-slider')!;
        await fixture.whenStable();
        expect(slider.getBoundingClientRect().width).toBeGreaterThan(60);
        expect(component.countRange()).toEqual([0, 61]);
        component.selectedCategories.set([FRANCHISE, GENRE]);
        fixture.detectChanges();
        expect(root.querySelector('.pi-list, .color-indicator')).toBeNull();
        for (const badge of root.querySelectorAll('.tracklist-count')) {
            const { width, height } = badge.getBoundingClientRect();
            expect(width).toBeCloseTo(height, 0);
            expect(getComputedStyle(badge).boxShadow).not.toBe('none');
        }
        for (const name of root.querySelectorAll('.tag-name')) {
            expect(getComputedStyle(name).color).toBe(getComputedStyle(document.body).color);
        }
        const handles = slider.querySelectorAll<HTMLElement>('[role="slider"]');
        expect(handles).toHaveLength(2);
        handles[1].dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft' }));
        fixture.detectChanges();
        expect(component.maxCount()).toBe(60);
        component.search.set('Drama');
        expect(component.highestCount()).toBe(61);
        expect(component.countRange()).toEqual([0, 60]);
        component.resetFilters();
        expect(component.countRange()).toEqual([0, 61]);

        await page.viewport(375, 812);
        expect(slider.getBoundingClientRect().width).toBe(0);
        component.filtersOpen.set(true);
        fixture.detectChanges();
        await vi.waitFor(() => {
            const mobile = document.querySelector<HTMLElement>('.mobile-range p-slider');
            expect(mobile?.getBoundingClientRect().width).toBeGreaterThan(60);
        });
        await page.viewport(1280, 800);
    });

    it('keeps restored bounds within a shrinking maximum', () => {
        component.minCount.set(65);
        component.maxCount.set(100);
        component.loadTags();
        expect(component.countRange()).toEqual([61, 61]);
        expect(component.groupedTags()[0].tags[0].tagName).toBe('Star Wars');
    });

    it('avoids a zero-width slider scale when all tags are unused', () => {
        const data = structuredClone(component.overview()!);
        for (const tags of Object.values(data.tagsByType)) {
            for (const tag of tags) tag.tracklistCounter = 0;
        }
        component.overview.set(data);
        fixture.detectChanges();
        expect(component.countRange()).toEqual([0, 0]);
        expect(fixture.nativeElement.querySelector('.desktop-range p-slider')).toBeNull();
    });

    it('offers four sort choices and fits the expanded search next to the mobile sort control', async () => {
        await page.viewport(375, 812);
        const toolbar = fixture.nativeElement.querySelector('.tag-toolbar') as HTMLElement;
        const sort = toolbar.querySelector<HTMLElement>('.tag-sort')!;
        await fixture.whenStable();
        sort.click();
        fixture.detectChanges();
        await vi.waitFor(() => expect(document.querySelectorAll('.p-select-option')).toHaveLength(4));
        document.querySelectorAll<HTMLElement>('.p-select-option')[3].click();
        fixture.detectChanges();
        await fixture.whenStable();
        expect(component.sortBy()).toBe('count');
        expect(component.descending()).toBe(true);
        expect(sort.textContent).toContain('Tracklisten');
        expect(sort.querySelector('.pi-sort-amount-down')).toBeTruthy();
        expect(toolbar.scrollWidth).toBeLessThanOrEqual(toolbar.clientWidth);
        toolbar.querySelector<HTMLButtonElement>('.search-toggle')!.click();
        const input = toolbar.querySelector<HTMLInputElement>('.tag-search')!;
        const close = toolbar.querySelector<HTMLButtonElement>('button[aria-label^="Suche schließen"]')!;
        expect(input.offsetHeight).toEqual(close.offsetHeight);
        expect(input.offsetWidth).toBeGreaterThan(80);
        component.search.set('Alien');
        fixture.detectChanges();
        const count = toolbar.querySelector<HTMLElement>('.tag-total')!;
        expect(count.offsetWidth).toBeGreaterThan(0);
        expect(count.textContent).toContain('1 von 4 Tags');
        expect(toolbar.scrollWidth).toBeLessThanOrEqual(toolbar.clientWidth);
        await page.viewport(1280, 800);
    });

    it('keeps large counters round and the toolbar on one line on narrow phones', async () => {
        await page.viewport(320, 720);
        const data = structuredClone(component.overview()!);
        data.tagsByType[GENRE][0].tracklistCounter = 1234;
        component.overview.set(data);
        component.sortBy.set('count');
        fixture.detectChanges();
        await fixture.whenStable();
        const root = fixture.nativeElement as HTMLElement;
        const badge = root.querySelector<HTMLElement>('.tracklist-count')!;
        expect(badge.textContent).toContain('1234');
        expect(badge.offsetWidth).toBe(badge.offsetHeight);
        expect(badge.scrollWidth).toBeLessThanOrEqual(badge.clientWidth);
        const toolbar = root.querySelector<HTMLElement>('.tag-toolbar')!;
        expect(toolbar.scrollWidth).toBeLessThanOrEqual(toolbar.clientWidth);
        toolbar.querySelector<HTMLButtonElement>('.search-toggle')!.click();
        expect(toolbar.scrollWidth).toBeLessThanOrEqual(toolbar.clientWidth);
        expect(toolbar.querySelector<HTMLElement>('.tag-search')!.offsetWidth).toBeGreaterThan(60);
        await page.viewport(1280, 800);
    });

    it('removes active filters independently and resets the remaining search', async () => {
        await page.viewport(320, 720);
        component.selectedCategories.set([GENRE, FRANCHISE]);
        component.spoiler.set(false);
        component.adult.set(false);
        component.minCount.set(0);
        component.maxCount.set(0);
        component.search.set('Drama');
        fixture.detectChanges();
        const root = fixture.nativeElement as HTMLElement;
        const filters = root.querySelector<HTMLElement>('.active-filters')!;
        expect(filters.scrollWidth).toBeLessThanOrEqual(filters.clientWidth);
        expect(filters.querySelectorAll('.filter-chip')).toHaveLength(6);
        expect(component.matchingCount()).toBe(0);
        const remove = (label: string) => {
            filters.querySelector<HTMLButtonElement>(`[aria-label="Filter entfernen: ${label}"]`)!.click();
            fixture.detectChanges();
        };
        remove('Franchise');
        expect(component.selectedCategories()).toEqual([GENRE]);
        remove('Ohne Spoiler');
        expect(component.matchingCount()).toBe(1);
        remove('Tracklisten ab 0');
        expect(component.maxCount()).toBe(0);
        remove('Tracklisten bis 0');
        remove('Ohne 18+');
        remove('Genre');
        expect(component.hasFilters()).toBe(false);
        expect(component.search()).toBe('Drama');
        filters.querySelector<HTMLButtonElement>('.reset-filters')!.click();
        fixture.detectChanges();
        expect(component.matchingCount()).toBeNull();
        expect(root.querySelector('.active-filters')).toBeNull();
        await page.viewport(1280, 800);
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
