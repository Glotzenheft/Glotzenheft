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
import { ActivatedRoute, provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { provideOptimus } from '@openng/optimus-ui/config';
import { MessageService } from '@openng/optimus-ui/api';
import { page } from 'vitest/browser';
import { of } from 'rxjs';
import { By } from '@angular/platform-browser';
import { DistributionChartComponent } from '../../../shared/charts/distribution-chart/distribution-chart.component';
import { RouterTestingHarness } from '@angular/router/testing';
import { TMDB_ROUTES } from '../tmdb.routes';
import { TagTemplateDetailComponent } from './tag-template-detail.component';
import { vi } from 'vitest';
import { glassPreset } from '../../../core/layout/glass-preset';
import { TracklistTagOverviewComponent } from './tracklist-tag/components/tracklist-tag-overview/tracklist-tag-overview.component';
import { TracklistTagService } from './tracklist-tag/services/tracklist-tag.service';
import { TracklistTagType } from './tracklist-tag/models/tracklist-tag-type.enum';

describe('Tag templates', () => {
    const genre = { id: 1, tracklistCounter: 2, tagName: 'Drama', tracklistTagType: TracklistTagType.GENRE, isAdult: false, isSpoiler: false };
    const studio = { id: 2, tracklistCounter: 5, tagName: 'Studio', tracklistTagType: TracklistTagType.STUDIO, isAdult: false, isSpoiler: true };
    const templates = [
        { id: 3, createdAt: '2026-12-29 12:00:00', name: 'Film', color: '#123456', description: 'Kino', tags: [genre, studio] },
        { id: 4, name: 'Serie', color: null, description: null, tags: [genre] },
    ];

    function setup() {
        TestBed.configureTestingModule({
            providers: [
                provideRouter([]), MessageService,
                provideOptimus({ theme: { preset: glassPreset } }),
                { provide: ActivatedRoute, useValue: { snapshot: { data: { templateMode: true } } } },
                { provide: TracklistTagService, useValue: { getTemplates: () => of(templates) } },
            ],
        });
        const fixture = TestBed.createComponent(TracklistTagOverviewComponent);
        fixture.detectChanges();
        return { fixture, host: fixture.nativeElement as HTMLElement };
    }

    it.each([320, 1440])('filters by contained tags and keeps the toolbar usable at %i px', async width => {
        await page.viewport(width, 800);
        const { fixture, host } = setup();
        const view = fixture.componentInstance;
        const toolbar = host.querySelector<HTMLElement>('.tag-toolbar')!;
        expect(toolbar.scrollWidth).toBeLessThanOrEqual(toolbar.clientWidth + 1);
        expect(view.highestCount()).toBe(2);
        expect(host.querySelector('.tracklist-count')!.textContent).toContain('2');
        expect(host.querySelector('.tag-card')!.getAttribute('style')).toContain('#123456');
        view.selectSort(view.sortOptions[2]);
        expect(view.visibleTemplates().map(t => t.name)).toEqual(['Serie', 'Film']);
        view.setCountRange([2, 2]);
        fixture.detectChanges();
        expect(host.querySelector('.filter-chip')!.textContent).toContain('Tags ab 2');
        expect(view.matchingCount()).toBe(1);
        host.querySelector<HTMLButtonElement>('.filter-chip')!.click();
        expect(view.matchingCount()).toBeNull();
        view.selectedCategories.set([TracklistTagType.STUDIO]);
        view.spoiler.set(true);
        toolbar.querySelector<HTMLButtonElement>('.search-toggle')!.click();
        view.search.set('Kino');
        fixture.detectChanges();
        expect(view.visibleTemplates().map(t => t.name)).toEqual(['Film']);
        expect(toolbar.scrollWidth).toBeLessThanOrEqual(toolbar.clientWidth + 1);
        expect(toolbar.querySelector<HTMLInputElement>('input')!.offsetWidth).toBeGreaterThan(45);
        expect(host.querySelectorAll('.tag-card')).toHaveLength(1);
        await page.viewport(1280, 800);
    });

    async function detail(width = 1440) {
        await page.viewport(width, 850);
        const saveTemplate = vi.fn(() => of(undefined));
        const deleteTemplate = vi.fn(() => of(undefined));
        const getTemplate = vi.fn(() => of(templates[0]));
        const unlinkTemplateTag = vi.fn(() => of({ ...templates[0], tags: [studio] }));
        TestBed.configureTestingModule({
            providers: [
                provideRouter([{ path: 'tmdb', children: TMDB_ROUTES }], withComponentInputBinding()), MessageService,
                provideOptimus({ theme: { preset: glassPreset } }),
                { provide: TracklistTagService, useValue: {
                    getTemplates: () => of(templates), getTemplate, unlinkTemplateTag,
                    getAllTags: () => of([genre, studio, { ...genre, id: 5, tagName: 'Action' }]), saveTemplate, deleteTemplate,
                } },
            ],
        });
        const harness = await RouterTestingHarness.create('/tmdb/tags/templates');
        const link = harness.routeNativeElement!.querySelector<HTMLAnchorElement>('.tag-link')!;
        expect(link.textContent.trim()).toBe('Film');
        expect(link.getAttribute('href')).toBe('/tmdb/tags/templates/3');
        link.click();
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(TestBed.inject(Router).url).toBe('/tmdb/tags/templates/3');
        const view = harness.routeDebugElement!.componentInstance as TagTemplateDetailComponent;
        return { harness, view, host: harness.routeNativeElement!, saveTemplate, deleteTemplate, getTemplate, unlinkTemplateTag };
    }

    it.each([320, 1440])('synchronizes the donut, legend and removable categories at %i px', async width => {
        const { harness, view, host } = await detail(width);
        expect(host.querySelector('h1')!.textContent).toBe('Film');
        expect(host.querySelector('.created')!.textContent).toContain('29.12.2026');
        expect(host.querySelector('.hero .category')).toBeNull();
        expect(host.querySelectorAll('.tracklist-count .remove-tag')).toHaveLength(2);
        expect(host.querySelectorAll('.group-header .add-tags')).toHaveLength(2);
        expect(host.querySelectorAll('.tag-group-section')).toHaveLength(2);
        expect(host.querySelector('[title="Studio"]')).toBeNull();
        expect(host.scrollWidth).toBeLessThanOrEqual(host.clientWidth + 1);
        const buttons = host.querySelectorAll<HTMLButtonElement>('.distribution button');
        expect(host.querySelector('.distribution .center strong')!.textContent).toBe('2');
        expect(host.querySelector('.distribution button small')!.textContent).toContain('50');
        expect(buttons).toHaveLength(2);
        buttons[0].click();
        harness.detectChanges();
        expect(host.querySelectorAll('.tag-card')).toHaveLength(1);
        expect(host.querySelector('.filter-chip')!.textContent).toContain('Genre');
        buttons[1].click();
        harness.detectChanges();
        expect(host.querySelectorAll('.tag-card')).toHaveLength(2);
        harness.routeDebugElement!.query(By.directive(DistributionChartComponent))
            .componentInstance.activate(view.entries()[1], 'segment');
        harness.detectChanges();
        expect(buttons[0].ariaPressed).toBe('false');
        expect(buttons[1].ariaPressed).toBe('true');
        host.querySelector<HTMLButtonElement>('.filter-chip')!.click();
        harness.detectChanges();
        expect(view.categories()).toEqual([]);
        expect(host.querySelectorAll('.tag-card')).toHaveLength(2);
        host.querySelector<HTMLButtonElement>('.search-toggle')!.click();
        harness.detectChanges();
        const toolbar = host.querySelector<HTMLElement>('.tag-toolbar')!;
        expect(toolbar.scrollWidth).toBeLessThanOrEqual(toolbar.clientWidth + 1);
    });

    it('manages tags without a category when the template is empty', async () => {
        const { harness, view, host, saveTemplate } = await detail();
        view.template.set({ ...view.template()!, tags: [] });
        harness.detectChanges();
        expect(host.querySelector<HTMLButtonElement>('.tag-table')!.disabled).toBe(true);
        view.actions.find(action => action.label === 'Tags verwalten')!.command();
        await vi.waitFor(() => expect(document.querySelector('p-picklist [title="Studio"]')).toBeTruthy());
        expect(document.querySelector('p-picklist [title="Drama"]')).toBeTruthy();
        expect(document.querySelector('#template-name')).toBeNull();
        document.querySelector<HTMLButtonElement>('button[aria-label="Alle verknüpfen"]')!.click();
        await vi.waitFor(() => expect(document.querySelector('p-picklist')!.textContent).toContain('Verknüpft (3)'));
        document.querySelector<HTMLButtonElement>('.p-dialog .footer-primary')!.click();
        await vi.waitFor(() => expect(saveTemplate).toHaveBeenCalledWith(
            expect.objectContaining({ name: 'Film', tagIds: [5, 1, 2] }), 3,
        ));
    });

    it.each([320, 1440])('opens the whole template in the table despite filters at %i px', async width => {
        const { harness, view, host } = await detail(width);
        view.toggleCategory({ key: 'genre', source: 'segment' });
        harness.detectChanges();
        const table = host.querySelector<HTMLButtonElement>('.tag-table')!;
        expect(table.textContent.trim()).toBe('Übersicht öffnen');
        expect(table.getBoundingClientRect().top).toBeGreaterThanOrEqual(host.querySelector('h1')!.getBoundingClientRect().bottom);
        table.click();
        await vi.waitFor(() => expect(document.querySelectorAll('.tracklist-tag-table .category-tags > *')).toHaveLength(2));
        const labels = [...document.querySelectorAll<HTMLElement>('.category-label')];
        const widths = labels.map(label => {
            const name = label.querySelector('span')!;
            const copy = label.querySelector('p-button')!;
            expect(getComputedStyle(name).whiteSpace).toBe('nowrap');
            return name.offsetWidth + copy.clientWidth + parseFloat(getComputedStyle(label).columnGap);
        });
        expect(Math.abs(labels[0].clientWidth - Math.max(...widths))).toBeLessThanOrEqual(2);
        const actions = document.querySelectorAll<HTMLButtonElement>('.tracklist-tag-table-dialog .glass-header-actions button');
        expect([...actions].map(button => button.ariaLabel)).toEqual(['Alle Tag-IDs kopieren', 'Tag-Tabelle schließen']);
        actions[1].click();
        await vi.waitFor(() => expect(document.querySelector('.tracklist-tag-table-dialog')).toBeNull());
    });

    it('opens a clearable category filter and preserves the other linked tags', async () => {
        const { host, saveTemplate, getTemplate } = await detail();
        host.querySelector<HTMLButtonElement>('.add-tags[aria-label*="Genre"]')!.click();
        await vi.waitFor(() => expect(document.querySelector('p-picklist [title="Action"]')).toBeTruthy());
        expect(document.querySelector('#template-name')).toBeNull();
        expect(document.querySelector('p-picklist [title="Studio"]')).toBeNull();
        document.querySelector<HTMLButtonElement>('button[aria-label="Alle verknüpfen"]')!.click();
        await vi.waitFor(() => expect(document.querySelector('p-picklist')!.textContent).toContain('Verknüpft (2)'));
        document.querySelector('.p-multiselect-clear-icon')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        await vi.waitFor(() => expect(document.querySelector('p-picklist [title="Studio"]')).toBeTruthy());
        document.querySelector<HTMLButtonElement>('.p-dialog .footer-primary')!.click();
        await vi.waitFor(() => expect(saveTemplate).toHaveBeenCalledWith({
            name: 'Film', description: 'Kino', color: '#123456', tagIds: [1, 2, 5],
        }, 3));
        await vi.waitFor(() => expect(getTemplate).toHaveBeenCalledTimes(2));
    });

    it('removes only the requested association and updates counts and filters', async () => {
        const { harness, host, view, unlinkTemplateTag } = await detail();
        view.toggleCategory({ key: 'genre', source: 'segment' });
        harness.detectChanges();
        host.querySelector<HTMLButtonElement>('.remove-tag')!.click();
        harness.detectChanges();
        await vi.waitFor(() => expect(document.querySelector('.footer-danger')).toBeTruthy());
        expect(document.querySelector('.p-dialog')!.textContent).toContain('Drama');
        expect(unlinkTemplateTag).not.toHaveBeenCalled();
        document.querySelector<HTMLButtonElement>('.p-dialog .footer-row button')!.click();
        harness.detectChanges();
        expect(view.pending()).toBeNull();
        expect(unlinkTemplateTag).not.toHaveBeenCalled();
        host.querySelector<HTMLButtonElement>('.remove-tag')!.click();
        harness.detectChanges();
        await vi.waitFor(() => expect(document.querySelector('.footer-danger')).toBeTruthy());
        document.querySelector<HTMLButtonElement>('.footer-danger')!.click();
        harness.detectChanges();
        expect(unlinkTemplateTag).toHaveBeenCalledExactlyOnceWith(3, 1);
        expect(view.categories()).toEqual([]);
        expect(view.entries().map(item => item.key)).toEqual(['studio']);
        expect(host.querySelector('.tag-total')!.textContent).toContain('1 Tag');
    });

    it('opens the saved selection and persists name, color and description', async () => {
        const { host, harness, saveTemplate, getTemplate } = await detail();
        host.querySelector<HTMLButtonElement>('.p-splitbutton-button')!.click();
        await vi.waitFor(() => expect(document.querySelector('#template-name')).toBeTruthy());
        await harness.fixture.whenStable();
        const name = document.querySelector<HTMLInputElement>('#template-name')!;
        expect(name.value).toBe('Film');
        name.value = 'Kinoabend';
        name.dispatchEvent(new Event('input'));
        document.querySelector<HTMLButtonElement>('.p-dialog .footer-primary')!.click();
        await vi.waitFor(() => expect(saveTemplate).toHaveBeenCalledWith({
            name: 'Kinoabend', description: 'Kino', color: '#123456', tagIds: [1, 2],
        }, 3));
        await vi.waitFor(() => expect(getTemplate).toHaveBeenCalledTimes(2));
    });

    it('requires confirmation before deleting and returns to the overview', async () => {
        const { view, harness, deleteTemplate } = await detail();
        view.actions.find(action => action.label === 'Vorlage löschen')!.command();
        harness.detectChanges();
        await vi.waitFor(() => expect(document.querySelector('.footer-danger')).toBeTruthy());
        expect(deleteTemplate).not.toHaveBeenCalled();
        document.querySelector<HTMLButtonElement>('.footer-danger')!.click();
        expect(deleteTemplate).toHaveBeenCalledWith(3);
        await harness.fixture.whenStable();
        expect(TestBed.inject(Router).url).toBe('/tmdb/tags/templates');
    });
});
