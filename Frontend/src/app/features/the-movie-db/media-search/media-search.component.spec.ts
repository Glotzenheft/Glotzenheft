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

import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';
import { page as browserPage } from 'vitest/browser';
import { SfwService } from '../../../core/settings/sfw.service';
import { signal } from '@angular/core';
import { CurrentAccountService } from '../../../core/auth/current-account.service';
import { SettingsService } from '../../../core/settings/settings.service';
import { MediaSearchComponent } from './media-search.component';

describe('MediaSearchComponent', () => {
    let http: HttpTestingController;
    let harness: RouterTestingHarness;
    const restricted = signal(false);
    const url = '/media/multi-search?q=Solaris';
    const storageKey = 'glotzenheft.search.view.v1';
    const movie = { id: 42, title: 'Solaris', release_date: '1972-01-01', vote_count: 0, genres: [], tracklists: [] };
    const tv = { id: 42, name: 'Solaris TV', first_air_date: '2024-01-01', genres: [], tracklists: [] };

    function request(type: string) {
        return http.expectOne(req => req.url === (type === 'person' ? '/api/search/person' : '/api/search/personal/' + type));
    }

    async function visit(path: string) {
        const page = await harness.navigateByUrl(path, MediaSearchComponent);
        harness.detectChanges();
        return page;
    }

    beforeEach(async () => {
        restricted.set(false);
        TestBed.configureTestingModule({
            providers: [
                { provide: SfwService, useValue: { restricted } },
                provideRouter([{ path: 'media/multi-search', component: MediaSearchComponent }]),
                provideHttpClient(), provideHttpClientTesting(),
            ],
        });
        http = TestBed.inject(HttpTestingController);
        harness = await RouterTestingHarness.create();
    });

    afterEach(() => {
        localStorage.removeItem(storageKey);
        vi.restoreAllMocks();
        http.verify();
    });

    it.each(['movies','multi'])('uses only the permitted public endpoint for %s', async key => {
        TestBed.inject(CurrentAccountService).account.set({
            id:1,username:'Ada',roles:['ROLE_USER'],status:'active',
            access:{plan:{id:1,name:'Basis',description:'',icon:'none',badge:'none'},
                planId:null,startsAt:null,expiresAt:null,refreshAt:null,
                features:{['search.'+key]:{name:'Suche',mode:'granted'}}},
        });
        await visit(url);
        const path = key === 'multi' ? '/api/search/multi' : '/api/search/movie';
        http.expectOne(req => req.url === path).flush({
            page:1,total_pages:1,total_results:1,results:[{...movie,media_type:'movie',tracklists:[{name:'Privat'}]}],
        });
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(harness.routeNativeElement?.querySelector('article')?.textContent).toContain('Solaris');
        expect(harness.routeNativeElement?.querySelector('article button.tracklists')).toBeNull();
        expect(harness.routeNativeElement?.querySelector('article h3 button')).toBeNull();
    });

    it.each(['movie', 'tv', 'person'])('refreshes %s results and previews when adult content changes', async type => {
        const settings = TestBed.inject(SettingsService);
        const page = { page: 1, total_pages: 0, total_results: 0, results: [] };
        await visit(url + '&type=' + type);
        const initial = request(type);
        expect(initial.request.params.get('include_adult')).toBe('false');
        initial.flush(page);
        for (const includeAdult of [true, false]) {
            settings.updateContent({ includeAdult });
            harness.detectChanges();
            const next = await vi.waitFor(() => request(type));
            expect(next.request.params.get('include_adult')).toBe(String(includeAdult));
            next.flush(page);
        }
    });

    it('refreshes cached hits on SFW changes even if the local search already excludes adult content', async () => {
        await visit(url + '&type=movie');
        const results = { page: 1, total_pages: 1, total_results: 2, results: [
            { ...movie, adult: true, title: 'Private' }, { ...movie, id: 43, adult: false },
        ] };
        request('movie').flush(results);
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(harness.routeNativeElement!.textContent).toContain('Private');
        restricted.set(true);
        harness.detectChanges();
        const next = await vi.waitFor(() => request('movie'));
        expect(next.request.params.get('include_adult')).toBe('false');
        next.flush(results);
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(harness.routeNativeElement!.textContent).not.toContain('Private');
        expect(harness.routeNativeElement!.querySelectorAll('article')).toHaveLength(1);
    });

    it('protects only marked images and resets a reveal when protection changes', async () => {
        const settings = TestBed.inject(SettingsService);
        settings.updateContent({ imageMode: 'cover' });
        const page = await visit(url + '&type=movie');
        page.setView('detailed');
        request('movie').flush({ page: 1, total_pages: 1, total_results: 2, results: [
            { ...movie, adult: true, poster_path: '/hidden.jpg', backdrop_path: '/bg.jpg' },
            { ...movie, id: 43, adult: false, poster_path: '/visible.jpg' },
        ] });
        await harness.fixture.whenStable();
        harness.detectChanges();
        const [marked, regular] = harness.routeNativeElement!.querySelectorAll('article');
        expect(regular.querySelector('img')?.src).toContain('/visible.jpg');
        expect(marked.querySelector('img')).toBeNull();
        marked.querySelector<HTMLButtonElement>('app-image-cover button')!.click();
        harness.detectChanges();
        expect(marked.querySelectorAll('img')).toHaveLength(2);
        settings.updateContent({ imageMode: 'blur', imageStrength: 50 });
        harness.detectChanges();
        for (const image of marked.querySelectorAll('img')) expect(image.style.filter).toContain('blur(18px)');
        settings.updateContent({ imageMode: 'dim' });
        harness.detectChanges();
        expect(marked.querySelector<HTMLImageElement>('.poster img')!.style.filter).toContain('brightness');
    });

    it('uses the selected view for placeholders until each result group settles', async () => {
        const page = await visit(url);
        const root = harness.routeNativeElement!;
        for (const view of ['cards', 'compact', 'detailed'] as const) {
            page.setView(view);
            harness.detectChanges();
            expect(root.querySelectorAll('.loading.' + view)).toHaveLength(2);
            expect(root.querySelector('.loading p-skeleton')).not.toBeNull();
            expect(root.querySelector('.loading :is(a, button)')).toBeNull();
        }

        request('movie').flush({ page: 1, total_pages: 1, total_results: 1, results: [movie] });
        // The TV request is intentionally still pending.
        await vi.waitFor(() => {
            harness.detectChanges();
            expect(root.querySelectorAll('.loading')).toHaveLength(1);
        });
        expect(root.querySelector('h3')?.textContent).toContain('Solaris');
        expect(root.querySelector('[aria-label="Serien"] .loading')).not.toBeNull();

        request('tv').flush({}, { status: 503, statusText: 'Unavailable' });
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(root.querySelector('p-skeleton')).toBeNull();
        expect(root.querySelector('[role=alert]')).not.toBeNull();
    });

    it.each([
        { films: [], series: [tv], first: 'Serien' },
        { films: [movie], series: [], first: 'Filme' },
        { films: [movie], series: [tv], first: 'Filme' },
        { films: [], series: [], first: 'Filme' },
    ])('shows $first first for films=$films and series=$series', async ({ films, series, first }) => {
        await visit(url);
        request('tv').flush({ page: 1, total_pages: series.length, total_results: series.length, results: series });
        request('movie').flush({ page: 1, total_pages: films.length, total_results: films.length, results: films });
        await harness.fixture.whenStable();
        harness.detectChanges();
        const groups = harness.routeNativeElement!.querySelectorAll('app-search-results section');
        expect(groups).toHaveLength(2);
        expect(groups[0].getAttribute('aria-label')).toBe(first);
    });

    it('loads both types, reuses previews, and distinguishes identical TMDB IDs', async () => {
        await visit(url);
        request('movie').flush({ page: 1, total_pages: 4, total_results: 71, results: [movie] });
        request('tv').flush({ page: 1, total_pages: 1, total_results: 1, results: [tv] });
        await harness.fixture.whenStable();
        harness.detectChanges();
        const root = harness.routeNativeElement!;
        expect(root.querySelectorAll('article')).toHaveLength(2);
        expect(root.textContent).toContain('1972');
        expect(root.textContent).toContain('2024');
        expect(root.querySelector('.rating')).toBeNull();
        await visit(url + '&type=tv');
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(root.querySelectorAll('article')).toHaveLength(1);
        const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
        root.querySelector<HTMLButtonElement>('article button')!.click();
        const lookup = http.expectOne(req => req.url === '/api/media');
        expect(lookup.request.params.get('tmdb_id')).toBe('42');
        expect(lookup.request.params.get('media_type')).toBe('tv');
        lookup.flush({ media_id: 7 });
        expect(navigate).toHaveBeenCalledWith('/tmdb/media/tv/7');
    });

    it('shows genres and separate personal tracklists in every view without opening the title', async () => {
        const page = await visit(url + '&type=tv');
        request('tv').flush({ page: 1, total_pages: 1, total_results: 2, results: [
            { ...tv, genres: ['Drama', 'Mystery'], tracklists: [
                { id: 8, name: 'Original', status: 'completed', season: 1, watchedEpisodes: 8 },
                { id: 9, name: 'Rewatch', status: 'watching', season: 1, watchedEpisodes: 1 },
            ] },
            { ...tv, id: 43, tracklists: [{ id: 10, name: 'Später', status: 'plan to watch' }] },
        ] });
        await harness.fixture.whenStable();
        const root = harness.routeNativeElement!;
        for (const view of ['cards', 'compact', 'detailed'] as const) {
            page.setView(view);
            harness.detectChanges();
            expect(root.querySelectorAll('.genre')).toHaveLength(2);
            expect(root.textContent).toContain('Drama');
            expect(root.textContent).toContain('2 Tracklisten');
            expect(root.textContent).toContain('Geplant');
        }
        root.querySelector<HTMLButtonElement>('.tracklists')!.click();
        harness.detectChanges();
        await harness.fixture.whenStable();
        const entries = document.querySelectorAll('.list-entry');
        expect(entries).toHaveLength(2);
        expect(entries[0].textContent).toContain('Abgeschlossen');
        expect(entries[0].textContent).toContain('8 Folgen gesehen');
        expect(entries[1].textContent).toContain('Rewatch');
        expect(entries[1].textContent).toContain('1 Folge gesehen');
    });

    it('only renders available backdrops in the detailed view and hides failed images', async () => {
        const page = await visit(url + '&type=movie');
        request('movie').flush({ page: 1, total_pages: 1, total_results: 2, results: [
            { ...movie, backdrop_path: '/scene.jpg' },
            { ...movie, id: 43, backdrop_path: null },
        ] });
        await harness.fixture.whenStable();
        harness.detectChanges();
        const root = harness.routeNativeElement!;
        expect(root.querySelector('.backdrop')).toBeNull();

        page.setView('detailed');
        harness.detectChanges();
        const images = root.querySelectorAll<HTMLImageElement>('img.backdrop');
        expect(images).toHaveLength(1);
        expect(images[0].src).toBe('https://image.tmdb.org/t/p/w780/scene.jpg');
        expect(images[0].alt).toBe('');
        images[0].dispatchEvent(new Event('load'));
        expect(images[0].classList.contains('loaded')).toBe(true);
        images[0].dispatchEvent(new Event('error'));
        expect(images[0].classList.contains('loaded')).toBe(false);

        page.setView('compact');
        harness.detectChanges();
        expect(root.querySelector('.backdrop')).toBeNull();
    });

    it.each([320, 768, 1024, 1440])('pages the filtered search from the toolbar at %i px', async width => {
        await browserPage.viewport(width, 850);
        const page = await visit(url + '&type=movie&year=1972&page=2');
        request('movie').flush({ page: 2, total_pages: 3, total_results: 45, results: [
            { ...movie, original_title: 'Solaris', original_language: 'en', vote_average: 8, vote_count: 21 },
            { ...movie, id: 43, original_title: 'ソラリス', original_language: 'ja', vote_average: 7, vote_count: 1 },
        ] });
        page.setView('detailed');
        await harness.fixture.whenStable();
        harness.detectChanges();

        const root = harness.routeNativeElement!;
        expect(root.querySelectorAll('h3 .original')).toHaveLength(1);
        expect(root.querySelector('h3 .original')?.textContent).toBe('(ソラリス)');
        expect(root.textContent).toContain('Englisch');
        expect(root.textContent).toContain('Japanisch');
        expect(root.textContent).toContain('21 Bewertungen');
        expect(root.textContent).toContain('1 Bewertung');
        expect(root.querySelectorAll('p-paginator')).toHaveLength(1);
        const pager = root.querySelector('.toolbar p-paginator')!;
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(pager.textContent).toContain('2 / 3');
        const toolbar = root.querySelector<HTMLElement>('.toolbar')!;
        expect(toolbar.scrollWidth).toBeLessThanOrEqual(toolbar.clientWidth + 1);
        expect(pager.getBoundingClientRect().right).toBeLessThanOrEqual(width);
        pager.querySelector<HTMLButtonElement>('.p-paginator-next')!.click();
        await vi.waitFor(() => expect(TestBed.inject(Router).url).toContain('page=3'));
        harness.detectChanges();
        const next = request('movie');
        expect(next.request.params.get('page')).toBe('3');
        expect(next.request.params.get('primary_release_year')).toBe('1972');
        expect(next.request.params.get('q')).toBe('Solaris');
        next.flush({ page: 3, total_pages: 3, total_results: 45, results: [movie] });
        await harness.fixture.whenStable();
    });

    it('keeps the successful group visible while retrying the other one', async () => {
        await visit(url);
        request('movie').flush({}, { status: 503, statusText: 'Unavailable' });
        request('tv').flush({ page: 1, total_pages: 1, total_results: 1, results: [tv] });
        await harness.fixture.whenStable();
        harness.detectChanges();
        const root = harness.routeNativeElement!;
        expect(root.textContent).toContain('Solaris TV');
        root.querySelector<HTMLButtonElement>('[role=alert] button')!.click();
        harness.detectChanges();
        request('movie').flush({ page: 1, total_pages: 0, total_results: 0, results: [] });
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(root.textContent).toContain('Keine Filme gefunden');
        expect(root.querySelector('app-search-results section')?.getAttribute('aria-label')).toBe('Serien');
    });

    it('cancels stale searches and maps year filters by endpoint', async () => {
        await visit(url + '&type=movie&year=1972&page=3');
        const film = request('movie');
        expect(film.request.params.get('primary_release_year')).toBe('1972');
        expect(film.request.params.get('page')).toBe('3');
        await visit(url + '&type=tv&year=2024');
        expect(film.cancelled).toBe(true);
        const series = request('tv');
        expect(series.request.params.get('first_air_date_year')).toBe('2024');
        expect(series.request.params.get('page')).toBe('1');
        series.flush({ page: 1, total_pages: 1, total_results: 1, results: [tv] });
        await harness.fixture.whenStable();
        harness.detectChanges();
    });

    it('restores a saved view and changes presentation without fetching again', async () => {
        localStorage.setItem(storageKey, 'compact');
        const page = await visit(url + '&type=person&year=1972');
        const people = request('person');
        expect(people.request.params.has('year')).toBe(false);
        people.flush({ page: 1, total_pages: 1, total_results: 1, results: [
            { id: 1, name: 'Alex', known_for_department: 'Acting', known_for: [movie] },
        ] });
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(page.view()).toBe('compact');
        page.setView('detailed');
        harness.detectChanges();
        expect(localStorage.getItem(storageKey)).toBe('detailed');
        expect(harness.routeNativeElement!.textContent).toContain('Bekannt aus: Solaris');
    });

    it('reports an expired session and cancels pending detail navigation on a new query', async () => {
        await visit(url + '&type=movie');
        request('movie').flush({ page: 1, total_pages: 1, total_results: 1, results: [movie] });
        await harness.fixture.whenStable();
        harness.detectChanges();
        const root = harness.routeNativeElement!;
        const open = root.querySelector<HTMLButtonElement>('article button')!;
        open.click();
        http.expectOne(req => req.url === '/api/media').flush({}, { status: 401, statusText: 'Unauthorized' });
        harness.detectChanges();
        expect(root.textContent).toContain('Deine Sitzung ist abgelaufen');
        open.click();
        const lookup = http.expectOne(req => req.url === '/api/media');
        await visit('/media/multi-search?q=Moon&type=movie');
        expect(lookup.cancelled).toBe(true);
        request('movie').flush({ page: 1, total_pages: 0, total_results: 0, results: [] });
        await harness.fixture.whenStable();
    });

    it('does not request empty terms or require browser storage', async () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error(); });
        const page = await visit('/media/multi-search?q=%20');
        expect(page.view()).toBe('cards');
    });
});
