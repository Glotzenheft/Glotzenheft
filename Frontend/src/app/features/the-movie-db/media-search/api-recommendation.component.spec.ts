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
import { HttpTestingController } from '@angular/common/http/testing';
import { vi } from 'vitest';
import { page } from 'vitest/browser';
import { provideAppTesting } from '../../../../testing/app-test-providers';
import { ApiRecommendationComponent } from './api-recommendation.component';

it.each([320,1440])('renders and filters recommendations without another request at %i px', async width => {
    await page.viewport(width, 850);
    TestBed.configureTestingModule({ providers: provideAppTesting() });
    const http = TestBed.inject(HttpTestingController);
    const storage = 'glotzenheft.recommendations.view.v1';
    const old = localStorage.getItem(storage);
    try {
        localStorage.setItem(storage, 'compact');
        const fixture = TestBed.createComponent(ApiRecommendationComponent);
        fixture.componentRef.setInput('inpIsMovie', false);
        fixture.componentRef.setInput('inpTmdbId', 42);
        fixture.autoDetectChanges();
        http.expectOne(r => r.url === '/api/tv/recommendations' && r.params.get('tmdb_series_id') === '42').flush({
            page: 1, total_pages: 2, total_results: 22, recommendations: [
                { id: 1, media_type: 'tv', name: 'Serie Eins' },
                { id: 1, media_type: 'movie', title: 'Film Eins' },
            ],
        });
        await fixture.whenStable();
        const host: HTMLElement = fixture.nativeElement;
        expect(host.querySelectorAll('.compact article')).toHaveLength(2);
        host.querySelector<HTMLButtonElement>('[aria-label="Ausführlich"]')!.click();
        expect(localStorage.getItem(storage)).toBe('detailed');
        const toolbar = host.querySelector<HTMLElement>('.toolbar')!;
        expect(toolbar.scrollWidth).toBeLessThanOrEqual(toolbar.clientWidth + 1);
        const tabs = toolbar.querySelectorAll('nav a');
        expect(tabs[0].getAttribute('aria-current')).toBe('page');
        tabs[1].dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        await fixture.whenStable();
        expect(host.querySelector('.detailed')?.textContent).toContain('Film Eins');
        expect(host.textContent).not.toContain('Serie Eins');
        tabs[2].dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        await fixture.whenStable();
        expect(host.textContent).toContain('Serie Eins');
        expect(host.textContent).not.toContain('Film Eins');
        expect(host.querySelectorAll('p-paginator')).toHaveLength(1);
        toolbar.querySelector<HTMLButtonElement>('.p-paginator-next')!.click();
        const next = await vi.waitFor(() => http.expectOne(r => r.url === '/api/tv/recommendations'
            && r.params.get('page') === '2' && r.params.get('tmdb_series_id') === '42'));
        next.flush({ page: 2, total_pages: 2, total_results: 22, recommendations: [] });
        await fixture.whenStable();
        expect(toolbar.textContent).toContain('2 / 2');
        expect(tabs[2].getAttribute('aria-current')).toBe('page');
        http.verify();
    } finally {
        if (old === null) localStorage.removeItem(storage);
        else localStorage.setItem(storage, old);
    }
});
