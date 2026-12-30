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
import { AssignmentData } from '../../services/assignment-save';

import { HttpTestingController } from '@angular/common/http/testing';
import { MessageService } from '@openng/optimus-ui/api';
import { DialogService, DynamicDialogRef } from '@openng/optimus-ui/dynamicdialog';
import { vi } from 'vitest';
import { provideOptimus } from '@openng/optimus-ui/config';
import { glassPreset } from '../../../../../../core/layout/glass-preset';
import { By } from '@angular/platform-browser';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TracklistTagDetailTracklistsTabComponent } from './tracklist-tag-detail-tracklists-tab/tracklist-tag-detail-tracklists-tab.component';
import { TracklistFormDialogComponent } from '../../../../tracklists/tracklist/components/tracklist-form-dialog/tracklist-form-dialog.component';
import { page, userEvent } from 'vitest/browser';
import { provideAppTesting } from '../../../../../../../testing/app-test-providers';
import { CurrentAccountService } from '../../../../../../core/auth/current-account.service';

import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TracklistTagDetailComponent } from './tracklist-tag-detail.component';

function allowTagStatistics() {
  TestBed.inject(CurrentAccountService).account.set({
    username:'Test',id:1,status:'active',roles:['ROLE_USER'],
    access:{plan:{id:1,name:'Standard',description:'',badge:'none',icon:'star'},planId:null,
      startsAt:null,expiresAt:null,refreshAt:null,features:Object.fromEntries([
        'tags.read','tags.statistics','tags.assign','tags.bulk','tags.update','tags.delete','tags.create',
        'tracklists.read','tracklists.update','tracklists.delete','tracklists.search','tracklists.filters','activities.tags',
      ].map(key => [key,{name:key,mode:'granted' as const}]))},
  });
}

describe('TracklistTagDetailComponent', () => {
  const statistics = {
    totalTracklists: 3, ratedTracklists: 2, unratedTracklists: 1, averageRating: 8.5,
    statusDistribution: { completed: 2, watching: 1 }, ratingDistribution: { 8: 1, 9: 1 },
  };
  let component: TracklistTagDetailComponent;
  let fixture: ComponentFixture<TracklistTagDetailComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [...provideAppTesting(), provideOptimus({theme: {preset: glassPreset}})],
      imports: [TracklistTagDetailComponent]
    })
    .compileComponents();

    allowTagStatistics();
    fixture = TestBed.createComponent(TracklistTagDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it.each([320, 375, 480, 768, 1024, 1280])('keeps both donuts inside the chart area at %i px', async (width) => {
    await page.viewport(width, 850);
    const host: HTMLElement = fixture.nativeElement;
    host.style.display = 'block';
    host.style.width = width - (width >= 1024 ? 240 : 48) + 'px';
    expect(host.querySelector('.loading-state p-skeleton')).not.toBeNull();
    expect(host.scrollWidth).toBeLessThanOrEqual(host.clientWidth);
    component.tagId = '7';
    component.ngOnChanges();
    TestBed.inject(HttpTestingController).expectOne('/api/tags/7/tracklists').flush({
      id: 7, tagName: 'Serien'.repeat(12), color: '#34bd9a', createdAt: '2026-10-12 13:15:00', description: 'Beschreibung des Tags', tracklistTagType: 'genre', statistics, tracklists: [{ id: 1, tracklistRating: 8, tracklistStatus: 'completed' }],
    });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(host.querySelector(".loading-state")).toBeNull();
    expect(host.querySelectorAll(".plot")).toHaveLength(2);
    const area = host.querySelector('.tracklist-tag-detail-charts')!.getBoundingClientRect();
    await vi.waitFor(() => expect(host.querySelectorAll('canvas')).toHaveLength(2), { timeout: 5000 });
    expect(host.querySelector('header')!.scrollWidth).toBeLessThanOrEqual(host.clientWidth);
    const charts = Array.from(host.querySelectorAll('canvas'), chart => chart.getBoundingClientRect());
    expect(charts).toHaveLength(2);
    for (const chart of charts) {
      expect(chart.width).toBeGreaterThan(150);
      expect(Math.abs(chart.height - chart.width)).toBeLessThan(2);
      expect(chart.left).toBeGreaterThanOrEqual(area.left - 1);
      expect(chart.right).toBeLessThanOrEqual(area.right + 1);
      expect(chart.bottom).toBeLessThanOrEqual(area.bottom + 1);
    }
    expect(charts[1].left >= charts[0].right || charts[1].top >= charts[0].bottom).toBe(true);
    expect(host.querySelector('.metrics')!.getBoundingClientRect().top).toBeGreaterThanOrEqual(area.bottom);
    const tabs = host.querySelector('p-tabs')!.getBoundingClientRect();
    expect(tabs.top).toBeGreaterThan(area.bottom);
  });

  it('uses the server summary independently of loaded rows and hides only unrated slices', () => {
    component.tagId = '7';
    component.ngOnChanges();
    TestBed.inject(HttpTestingController).expectOne('/api/tags/7/tracklists').flush({
      id: 7, tagName: 'Test', statistics, tracklists: [],
    });
    fixture.detectChanges();
    expect(component.totalTracklists()).toBe(3);
    expect(component.averageRating()).toBe('8,5');
    expect(component.statusEntries().map(entry => entry.value)).toEqual([1, 2]);
    expect(component.ratingEntries().map(entry => entry.name)).toEqual(['9 ★', '8 ★', 'Unbewertet']);
    component.showUnratedTracklists.set(false);
    fixture.detectChanges();
    expect(component.ratingEntries().length).toBe(2);
    const host: HTMLElement = fixture.nativeElement;
    const legend = host.querySelector<HTMLButtonElement>('app-distribution-chart button')!;
    legend.dispatchEvent(new Event('mouseenter'));
    fixture.detectChanges();
    expect(host.querySelector('.center')?.textContent).toContain('Am glotzen');
    expect(component.averageRating()).toBe('8,5');
  });

  it('renders empty states without a made-up rating or a chart', () => {
    component.tagId = '7';
    component.ngOnChanges();
    TestBed.inject(HttpTestingController).expectOne('/api/tags/7/tracklists').flush({
      id: 7, tagName: 'Test', tracklists: [], statistics: {
        totalTracklists: 0, ratedTracklists: 0, unratedTracklists: 0, averageRating: null,
        statusDistribution: { completed: 0 }, ratingDistribution: {},
      },
    });
    fixture.detectChanges();
    expect(component.averageRating()).toBe('–');
    expect(fixture.nativeElement.textContent).toContain('Noch keine Tracklisten verknüpft.');
    expect(fixture.nativeElement.querySelector('canvas')).toBeNull();
  });

  it('saves both sets of IDs and reloads the tag once', () => {
    const http = TestBed.inject(HttpTestingController);
    component.tagId = '7';
    component.ngOnChanges();
    const url = '/api/tags/7/tracklists';
    http.expectOne(url).flush({ id: 7, tracklists: [{ id: 1 }] });
    const ref = new DynamicDialogRef();
    const dialogs = fixture.debugElement.injector.get(DialogService);
    const open = vi.spyOn(dialogs, 'open').mockReturnValue(ref);
    component.manageTracklists();
    (open.mock.calls[0][1]!.data as AssignmentData).save({ added: [2, 3], removed: [1] }).subscribe({ complete: () => ref.close(true) });
    const add = http.expectOne({ method: 'POST', url });
    expect(add.request.body).toEqual({ tracklist_ids: [2, 3] });
    add.flush(null);
    const remove = http.expectOne({ method: 'DELETE', url });
    expect(remove.request.body).toEqual({ tracklist_ids: [1] });
    remove.flush(null);
    http.expectOne({ method: 'GET', url }).flush({ id: 7, statistics: {...statistics, totalTracklists: 2}, tracklists: [{ id: 2 }, { id: 3 }] });
    expect(component.totalTracklists()).toBe(2);
    expect(component.savingTracklists()).toBe(false);
    http.verify();
  });
});

describe('Tag detail card actions', () => {
  const url = '/api/tags/7/tracklists';
  const tracklists = [
    {id: 42, mediaId: 1, mediaType: 'tv', mediaName: 'Serientitel', mediaAdult: true, tracklistName: 'Kurz', tracklistSeasonFirstEpisodeNumber: 1, tracklistSeasonLastEpisodeNumber: 10, watchedEpisodes: 6, tracklistStatus: 'completed', tracklistRating: 9},
    {id: 43, mediaId: 2, mediaType: 'movie', mediaName: 'Film', tracklistName: 'Ein sehr langer Tracklistenname mit vielen Wörtern, der sicher in die nächste Zeile umbricht', tracklistStatus: 'watching', tracklistRating: null},
  ];
  const tag = {
    id: 7, tagName: 'Marvel Cinematic Universe', color: '#34bd9a', tracklistTagType: 'franchise',
    createdAt: '2026-10-12 13:15:00', updatedAt: '2026-10-14 15:10:00', description: 'Filme und Serien aus dem Marvel-Universum.',
    tracklists, statistics: {
      totalTracklists: 2, ratedTracklists: 1, unratedTracklists: 1, averageRating: 9,
      statusDistribution: { completed: 1, watching: 1 }, ratingDistribution: { 9: 1 },
    },
  };

  async function setup(width = 1130, response = tag) {
    await page.viewport(width, 1590);
    TestBed.configureTestingModule({
      providers: [
        ...provideAppTesting(), provideOptimus({theme: {preset: glassPreset}}),
        provideRouter([{path: 'tags/:tagId', component: TracklistTagDetailComponent, children: [
          {path: 'tracklists', component: TracklistTagDetailTracklistsTabComponent},
        ]}], withComponentInputBinding()),
      ],
    });
    allowTagStatistics();
    const harness = await RouterTestingHarness.create('/tags/7/tracklists');
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(url).flush(response);
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    const host = harness.routeNativeElement!;
    return { harness, http, host };
  }

  it('opens the assignment dialog from an empty tag', async () => {
    const { harness, host } = await setup(375, { ...tag, tracklists: [], statistics: {
      ...tag.statistics, totalTracklists: 0, ratedTracklists: 0, unratedTracklists: 0,
      statusDistribution: { completed: 0, watching: 0 }, ratingDistribution: { 9: 0 },
    } });
    const ref = new DynamicDialogRef();
    const open = vi.spyOn(harness.routeDebugElement!.injector.get(DialogService), 'open').mockReturnValue(ref);
    expect(host.querySelector('.empty-state')?.textContent).toContain('Noch keine Tracklisten verknüpft');
    host.querySelector<HTMLButtonElement>('.empty-state button')!.click();
    expect(open).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({data: { tracklists: [], save: expect.any(Function) }}));
    ref.close();
  });

  it('removes one chip and resets search and filters while preserving sorting', async () => {
    const { harness, host, http } = await setup(320);
    await harness.navigateByUrl('/tags/7/tracklists?search=Kurz&status=completed&rating=8,9&mediaType=tv&sortOrder=desc');
    harness.detectChanges();
    const router = TestBed.inject(Router);
    const chips = () => Array.from(host.querySelectorAll<HTMLButtonElement>('.filter-chip'));
    expect(chips().map(chip => chip.textContent?.trim())).toEqual(['Abgeschlossen', 'Serie', '9 ★', '8 ★']);
    expect(host.querySelector('.filter-toggle')?.textContent).toContain('4 Filter');
    const row = host.querySelector<HTMLElement>('.active-filters')!;
    expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
    chips()[2].click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(chips()).toHaveLength(3);
    expect(router.parseUrl(router.url).queryParams).toEqual({
      search: 'Kurz', status: 'completed', rating: '8', mediaType: 'tv', sortOrder: 'desc',
    });
    expect(host.querySelector('.empty-state')?.textContent).toContain('Keine Treffer');
    expect(host.querySelector('section:nth-child(2) button[aria-pressed="true"]')).toBeNull();
    host.querySelector<HTMLButtonElement>('.reset-filters')!.click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(router.parseUrl(router.url).queryParams).toEqual({sortOrder: 'desc'});
    expect(host.querySelector('.active-filters')).toBeNull();
    expect(host.querySelector('.empty-state')).toBeNull();
    expect(host.querySelectorAll('p-card')).toHaveLength(2);
    http.verify();
  });

  it('combines chart and metric filters in the URL and clears them without reloading', async () => {
    const { harness, host, http } = await setup();
    const router = TestBed.inject(Router);
    const params = () => router.parseUrl(router.url).queryParams;
    const settle = async () => {
      await harness.fixture.whenStable();
      harness.detectChanges();
    };
    const metrics = host.querySelectorAll<HTMLButtonElement>('.metrics button');
    const scores = host.querySelectorAll<HTMLButtonElement>('section:nth-child(2) app-distribution-chart button');
    const status = harness.routeDebugElement!.queryAll(By.css('.plot'))[0];
    status.triggerEventHandler('chartClick', { dataIndex: 1 });
    await settle();
    expect(params()).toEqual({status: 'completed'});
    expect(metrics[1].getAttribute('aria-pressed')).toBe('true');
    expect(host.querySelectorAll('p-card')).toHaveLength(1);
    scores[0].click();
    await settle();
    expect(params()).toEqual({status: 'completed', rating: '9'});
    expect(scores[0].getAttribute('aria-pressed')).toBe('true');
    expect(host.querySelector('p-card a')!.textContent).toContain('Kurz');
    metrics[1].click();
    await settle();
    expect(params()).toEqual({rating: '9'});
    scores[0].click();
    await settle();
    expect(params()).toEqual({});
    expect(host.querySelectorAll('p-card')).toHaveLength(2);
    scores[1].click();
    await settle();
    expect(params()).toEqual({rating: 'unrated'});
    expect(host.querySelector('p-card a')!.textContent).toContain('Ein sehr langer');
    metrics[2].click();
    await settle();
    expect(params()).toEqual({rating: 'rated'});
    expect(host.querySelector('p-card a')!.textContent).toContain('Kurz');
    metrics[0].click();
    await settle();
    expect(params()).toEqual({});
    http.verify();
  });

  it('toggles legend entries independently and isolates a segment even when already selected', async () => {
    const { harness, host } = await setup();
    const router = TestBed.inject(Router);
    const params = () => router.parseUrl(router.url).queryParams;
    const legends = Array.from(host.querySelectorAll('app-distribution-chart'),
      chart => chart.querySelectorAll<HTMLButtonElement>('button'));
    const plots = harness.routeDebugElement!.queryAll(By.css('.plot'));
    const settle = async () => {
      await harness.fixture.whenStable();
      harness.detectChanges();
    };
    for (const legend of legends) {
      for (const button of legend) {
        button.click();
        await settle();
        expect(button.getAttribute('aria-pressed')).toBe('true');
      }
    }
    expect(params()).toEqual({status: 'watching,completed', rating: '9,unrated'});
    expect(host.querySelectorAll('p-card')).toHaveLength(2);
    plots[0].triggerEventHandler('chartClick', { dataIndex: 1 });
    await settle();
    expect(params()).toEqual({status: 'completed', rating: '9,unrated'});
    plots[1].triggerEventHandler('chartClick', { dataIndex: 0 });
    await settle();
    expect(params()).toEqual({status: 'completed', rating: '9'});
    expect(host.querySelectorAll('p-card')).toHaveLength(1);
    plots[1].triggerEventHandler('chartClick', { dataIndex: 0 });
    await settle();
    expect(params()).toEqual({status: 'completed'});
  });

  it.each([320, 390, 1440])('switches card titles without changing the query at %i px', async width => {
    const rows = [{ ...tracklists[0], mediaOriginalName: 'Original title' }, tracklists[1]];
    const { host, harness, http } = await setup(width, {...tag, tracklists: rows});
    const toolbar = host.querySelector<HTMLElement>('.tracklist-tag-detail-tracklists-tab-toolbar')!;
    const compact = toolbar.querySelector<HTMLButtonElement>('.view-toggle')!;
    expect(toolbar.scrollWidth).toBeLessThanOrEqual(toolbar.clientWidth);
    const mobile = width < 500;
    expect(compact.offsetWidth > 0).toBe(mobile);
    if (mobile) {
      toolbar.querySelector<HTMLButtonElement>('.search-toggle')!.click();
      const close = toolbar.querySelector<HTMLButtonElement>('[aria-label="Suche schließen und leeren"]')!;
      const sort = toolbar.querySelector('.sort-toggle')!;
      expect(close.getBoundingClientRect().right).toBeCloseTo(sort.getBoundingClientRect().right, 0);
      close.click();
      compact.click();
      harness.detectChanges();
      await harness.fixture.whenStable();
    }
    const panel = document.querySelector<HTMLElement>(mobile ? '.mobile-view' : '.desktop-view')!;
    expect(panel.getBoundingClientRect().right).toBeLessThanOrEqual(width);
    const buttons = panel.querySelectorAll<HTMLElement>('p-togglebutton');
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(buttons).toHaveLength(6);
    expect(buttons[0].ariaPressed).toBe('true');
    expect(buttons[5].ariaPressed).toBe('true');
    const active = getComputedStyle(buttons[5]);
    expect(active.color).toBe(active.borderTopColor);
    expect(active.color).not.toBe(getComputedStyle(buttons[4]).color);
    for (const button of buttons) {
      expect(button.offsetWidth).toBeGreaterThan(0);
      expect(button.scrollWidth).toBeLessThanOrEqual(button.clientWidth);
    }
    const titles = () => Array.from(host.querySelectorAll('.tracklist-title a'), link => link.textContent?.trim());
    for (const [index, title] of ['Kurz', 'Serientitel', 'Original title'].entries()) {
      buttons[index].click();
      harness.detectChanges();
      await harness.fixture.whenStable();
      expect(buttons[index].getAttribute('aria-pressed')).toBe('true');
      expect(getComputedStyle(buttons[index]).fontWeight).toBe('700');
      expect(titles()).toContain(title);
    }
    expect(titles()).toContain('Film');
    expect(TestBed.inject(Router).url).toBe('/tags/7/tracklists');
    http.verify();
  });

  it('collapses the view controls only while the toolbar runs out of space', async () => {
    const { host } = await setup(1440);
    const grid = host.querySelector<HTMLElement>('app-tracklist-grid')!;
    const compact = grid.querySelector<HTMLElement>('.view-toggle')!;
    const options = grid.querySelector<HTMLElement>('.desktop-view')!;
    const count = grid.querySelector<HTMLElement>('.tracklist-count')!;
    const input = grid.querySelector<HTMLInputElement>('.tracklist-search')!;
    const opener = grid.querySelector<HTMLButtonElement>('.search-toggle')!;
    const check = async (collapsed: boolean) => {
      await expect.poll(() => compact.offsetWidth > 0).toBe(collapsed);
      const toolbar = grid.querySelector<HTMLElement>('.tracklist-tag-detail-tracklists-tab-toolbar')!;
      expect(toolbar.scrollWidth).toBeLessThanOrEqual(toolbar.clientWidth);
      expect(getComputedStyle(options).visibility).toBe(collapsed ? 'hidden' : 'visible');
      const center = (node: HTMLElement) => node.getBoundingClientRect().top + node.offsetHeight / 2;
      expect(Math.abs(center(count) - center(opener.hidden ? input : opener))).toBeLessThan(1);
    };
    grid.style.width = '1130px';
    await check(false);
    opener.click();
    await check(true);
    const field = grid.querySelector<HTMLElement>('.search-field')!;
    const sort = grid.querySelector<HTMLElement>('.sort-toggle')!;
    expect(field.offsetWidth).toBeCloseTo(parseFloat(getComputedStyle(field).maxWidth), 0);
    expect(compact.getBoundingClientRect().left).toBeGreaterThan(count.getBoundingClientRect().right);
    expect(sort.offsetHeight).toBe(field.offsetHeight);
    grid.style.width = '775px';
    const initialCount = count.textContent;
    count.textContent = '417 von 1294 Tracklisten';
    await check(true);
    count.textContent = initialCount;
    grid.style.width = '1400px';
    await check(false);
    grid.style.width = '1130px';
    await check(true);
    grid.querySelector<HTMLButtonElement>('[aria-label="Suche schließen und leeren"]')!.click();
    await check(false);
    grid.style.width = '900px';
    await check(true);
  });

  it.each([320, 1130])('applies the dialog draft only on confirmation at %i px', async width => {
    const { host, harness, http } = await setup(width);
    await page.viewport(width, 640);
    const router = TestBed.inject(Router);
    const settle = async () => {
      harness.detectChanges();
      await harness.fixture.whenStable();
      harness.detectChanges();
    };
    const controls = Array.from(host.querySelectorAll<HTMLElement>('.toolbar-right > .action-tile:not(.view-toggle)'));
    expect(controls).toHaveLength(3);
    const search = host.querySelector<HTMLElement>('.search-toggle')!;
    for (const control of controls) {
      expect(control.offsetHeight).toBe(search.offsetHeight);
      expect(getComputedStyle(control).backgroundImage).toBe(getComputedStyle(search).backgroundImage);
    }
    host.querySelector<HTMLButtonElement>('.filter-toggle')!.click();
    await settle();
    const dialog = document.querySelector<HTMLElement>('.tracklist-filter-dialog')!;
    const option = (value: string) => dialog.querySelector<HTMLButtonElement>(`[data-value="${value}"]`)!;
    const actions = dialog.querySelectorAll<HTMLButtonElement>('.filter-actions button');
    const header = dialog.querySelector<HTMLElement>('.p-dialog-header .action-tile')!;
    const help = header.querySelector<HTMLButtonElement>('.help-button')!;
    const close = header.querySelector<HTMLButtonElement>('[aria-label="Filter schließen"]')!;
    expect(help.getBoundingClientRect().right).toBeLessThanOrEqual(close.getBoundingClientRect().left);
    expect(help.offsetTop).toBe(close.offsetTop);
    expect(help.querySelector('.pi-info-circle')).toBeTruthy();
    for (const [active, inactive] of [[help, close], [close, help]]) {
      await userEvent.hover(active);
      expect(getComputedStyle(active).backgroundColor).not.toBe(getComputedStyle(inactive).backgroundColor);
    }
    for (const tile of [header, option('watching'), ...actions]) {
      expect(getComputedStyle(tile).backgroundImage).toBe(getComputedStyle(header).backgroundImage);
      expect(getComputedStyle(tile).boxShadow).toBe(getComputedStyle(search).boxShadow);
    }
    const applyStyle = getComputedStyle(actions[1]);
    expect(applyStyle.fontWeight).toBe('700');
    expect(applyStyle.color).toBe(getComputedStyle(dialog.querySelector('.pi-check-circle')!).color);
    expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth);
    const content = dialog.querySelector<HTMLElement>('.p-dialog-content')!;
    expect(content.scrollWidth).toBeLessThanOrEqual(content.clientWidth);
    const footer = dialog.querySelector<HTMLElement>('.filter-footer')!;
    expect(footer.getBoundingClientRect().bottom).toBeLessThan(dialog.getBoundingClientRect().bottom);
    expect(dialog.querySelector('.guide')).toBeNull();
    expect(actions[1].getBoundingClientRect().bottom).toBeLessThanOrEqual(640);
    expect(actions[1].getBoundingClientRect().right).toBeLessThanOrEqual(width);
    option('watching').click();
    await settle();
    expect(option('watching').dataset['mode']).toBe('include');
    option('watching').click();
    option('9').click();
    await settle();
    expect(option('watching').dataset['mode']).toBe('exclude');
    expect(host.querySelectorAll('p-card')).toHaveLength(2);
    expect(router.parseUrl(router.url).queryParams).toEqual({});
    actions[0].click();
    await settle();
    expect(option('watching').dataset['mode']).toBe('neutral');
    option('watching').click();
    option('watching').click();
    option('9').click();
    option('watched').click();
    await settle();
    const counts = dialog.querySelector<HTMLElement>('.filter-counts')!;
    expect(counts.textContent).toMatch(/2\s+eingeschlossen\s*1\s+ausgeschlossen/);
    const center = (node: HTMLElement) => node.getBoundingClientRect().left + node.getBoundingClientRect().width / 2;
    expect(Math.abs(center(counts) - center(footer))).toBeLessThan(1);
    expect(option('adult').textContent?.trim()).toBe('18+');
    help.click();
    await settle();
    expect(document.querySelector('.filter-help .guide')).toBeTruthy();
    const escape = () => document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}));
    escape();
    await settle();
    expect(document.querySelector('.filter-help .guide')).toBeNull();
    expect(dialog.isConnected).toBe(true);
    expect(option('watching').dataset['mode']).toBe('exclude');
    actions[1].click();
    await settle();
    expect(router.parseUrl(router.url).queryParams).toEqual({rating: '9', exclude: 'watching', features: 'watched'});
    expect(host.querySelectorAll('p-card')).toHaveLength(1);
    expect(host.querySelector('.filter-chip.excluded')?.textContent).toContain('Am glotzen');
    host.querySelector<HTMLButtonElement>('.filter-toggle')!.click();
    await settle();
    expect(document.querySelector('.tracklist-filter-dialog')).toBeTruthy();
    escape();
    await settle();
    expect(document.querySelector('.tracklist-filter-dialog')).toBeNull();
    expect(host.querySelector('section:nth-child(2) button[aria-pressed="true"]')?.textContent).toContain('9 ★');
    host.querySelector<HTMLButtonElement>('.metrics button')!.click();
    await settle();
    expect(router.parseUrl(router.url).queryParams).toEqual({});
    http.verify();
  });

  it('keeps unrated rows when excluding a score and honours negative feature filters', async () => {
    const { harness, host } = await setup();
    await harness.navigateByUrl('/tags/7/tracklists?features=adult');
    expect(host.querySelectorAll('p-card')).toHaveLength(1);
    expect(host.querySelector('p-card a')!.textContent).toContain('Kurz');
    const filter = host.querySelector<HTMLElement>('.filter-toggle')!;
    expect(getComputedStyle(filter).whiteSpace).toBe('nowrap');
    expect(filter.scrollWidth).toBeLessThanOrEqual(filter.clientWidth);
    await harness.navigateByUrl('/tags/7/tracklists?exclude=adult');
    expect(host.querySelectorAll('p-card')).toHaveLength(1);
    expect(host.querySelector('p-card a')!.textContent).toContain('Ein sehr langer');
    await harness.navigateByUrl('/tags/7/tracklists?exclude=9,watched');
    expect(host.querySelectorAll('p-card')).toHaveLength(1);
    expect(host.querySelector('p-card a')!.textContent).toContain('Ein sehr langer');
    await harness.navigateByUrl('/tags/7/tracklists?exclude=watching');
    expect(host.querySelectorAll('p-card')).toHaveLength(1);
    expect(host.querySelector('p-card a')!.textContent).toContain('Kurz');
  });

  it('sorts locally by progress, tag count and timestamps while combining features', async () => {
    const rows = [
      {...tracklists[0], tags: [{id: 1, tagName: 'Drama'}], createdAt: '2025-01-01', tracklistLanguage: 'de', tracklistSubtitle: 'en'},
      {...tracklists[1], tags: [], createdAt: '2026-01-01', tracklistLanguage: 'de'},
    ];
    const { harness, host, http } = await setup(900, {...tag, tracklists: rows});
    for (const sort of ['watchedEpisodes', 'tagCount']) {
      await harness.navigateByUrl('/tags/7/tracklists?sortBy=' + sort);
      expect(host.querySelector('p-card a')!.textContent).toContain('Ein sehr langer');
    }
    await harness.navigateByUrl('/tags/7/tracklists?sortBy=createdAt');
    expect(host.querySelector('p-card a')!.textContent).toContain('Kurz');
    await harness.navigateByUrl('/tags/7/tracklists?features=language,subtitle,tags&exclude=rewatching');
    expect(host.querySelectorAll('p-card')).toHaveLength(1);
    expect(host.querySelector('p-card a')!.textContent).toContain('Kurz');
    http.verify();
  });

  it('restores a specific score from the URL and preserves search and sorting', async () => {
    const { harness, host } = await setup();
    await harness.navigateByUrl('/tags/7/tracklists?rating=8&search=Kurz&sortOrder=desc');
    harness.detectChanges();
    expect(host.querySelectorAll('p-card')).toHaveLength(0);
    host.querySelector<HTMLButtonElement>('section:nth-child(2) app-distribution-chart button')!.click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    const router = TestBed.inject(Router);
    expect(router.parseUrl(router.url).queryParams).toEqual({rating: '8,9', search: 'Kurz', sortOrder: 'desc'});
    expect(host.querySelectorAll('p-card')).toHaveLength(1);
  });

  it('aligns the posters and counts the search results, including when clearing with Escape', async () => {
    const { harness, host } = await setup();
    expect(host.querySelector('header')!.getBoundingClientRect().height).toBeLessThan(160);
    const rect = (selector: string) => host.querySelector(selector)!.getBoundingClientRect();
    const center = (rect('.back').right + rect('.tag-actions').left) / 2;
    for (const selector of ['h1', '.category']) {
      expect(Math.abs((rect(selector).left + rect(selector).right) / 2 - center)).toBeLessThan(1);
    }
    expect(rect('.category').top).toBeGreaterThan(rect('h1').bottom);
    expect(rect('.created').right).toBeLessThan(rect('.category').left);
    expect(rect('.updated').right).toBeCloseTo(rect('.tag-actions').right, 0);
    expect(rect('.updated').top).toBe(rect('.created').top);
    const posters = host.querySelectorAll('app-tracklist-poster-summary');
    expect(posters).toHaveLength(2);
    expect(posters[1].textContent).toContain('Abgeschlossen');
    expect(posters[0].parentElement!.getBoundingClientRect().top)
      .toBe(posters[1].parentElement!.getBoundingClientRect().top);
    const count = host.querySelector('.tracklist-count')!;
    expect(count.textContent).toContain('2 Tracklisten');
    const opener = host.querySelector<HTMLButtonElement>('.search-toggle')!;
    opener.click();
    const input = host.querySelector<HTMLInputElement>('.tracklist-search')!;
    expect(document.activeElement).toBe(input);
    input.value = 'Serientitel';
    input.dispatchEvent(new Event('input'));
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(count.textContent?.trim()).toBe('2 Tracklisten');
    host.querySelector<HTMLButtonElement>('.search-submit')!.click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(count.textContent?.trim()).toMatch(/1 von\s+2 Tracklisten/);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(document.activeElement).toBe(opener);
    expect(host.querySelectorAll('p-card')).toHaveLength(2);
  });

  it('moves the sticky toolbar with the mobile header in both directions', async () => {
    const { host } = await setup(375);
    const toolbar = host.querySelector<HTMLElement>('.tracklist-tag-detail-tracklists-tab-toolbar')!;
    host.style.cssText = 'height: 350px; overflow: auto; --padding--top-bottom: 12px; padding-top: 12px';
    host.scrollTop = toolbar.getBoundingClientRect().top - host.getBoundingClientRect().top + 50;
    for (const offset of [6, 60, 6]) {
      host.style.setProperty('--mobile-sticky-top', offset + 'px');
      await vi.waitFor(() => {
        expect(toolbar.getBoundingClientRect().top - host.getBoundingClientRect().top).toBeCloseTo(offset, 0);
      });
    }
  });

  it('keeps both mobile actions on one line and opens the three-item menu', async () => {
    const { harness, host } = await setup(320);
    const button = host.querySelector<HTMLButtonElement>('.mobile-actions')!;
    const back = host.querySelector('.back')!.getBoundingClientRect();
    const menu = button.getBoundingClientRect();
    expect(menu.left).toBeGreaterThan(back.right);
    expect(Math.abs(menu.top + menu.height / 2 - back.top - back.height / 2)).toBeLessThan(1);
    expect(host.querySelector('.tag-actions')!.getBoundingClientRect().width).toBe(0);
    button.click();
    harness.detectChanges();
    await harness.fixture.whenStable();
    const items = Array.from(document.querySelectorAll('.p-menu [role="menuitem"]'));
    expect(items.map(item => item.textContent?.trim())).toEqual([
      'Tracklisten verwalten', 'Tag bearbeiten', 'Tag löschen',
    ]);
  });

  it('opens the assignment dialog from the primary action and exposes tag actions in the menu', async () => {
    const { harness, host } = await setup();
    const ref = new DynamicDialogRef();
    const open = vi.spyOn(harness.routeDebugElement!.injector.get(DialogService), 'open').mockReturnValue(ref);
    host.querySelector<HTMLButtonElement>('.p-splitbutton-button')!.click();
    expect(open).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      header: 'Tracklisten verwalten', data: { tracklists, save: expect.any(Function) },
    }));
    ref.close();
    host.querySelector<HTMLButtonElement>('.p-splitbutton-dropdown')!.click();
    harness.detectChanges();
    await harness.fixture.whenStable();
    expect(document.body.textContent).toContain('Tag bearbeiten');
    expect(document.body.textContent).toContain('Tag löschen');
  });

  it('keeps the card available after cancelling an edit without reloading the tag', async () => {
    const { harness, host, http } = await setup();
    const ref = new DynamicDialogRef();
    vi.spyOn(harness.routeDebugElement!.injector.get(DialogService), 'open').mockReturnValue(ref);
    const button = host.querySelector<HTMLButtonElement>('button[aria-label="Trackliste bearbeiten: Kurz"]')!;
    button.click();
    http.expectOne('/api/tracklists/42').flush(tracklists[0]);
    ref.close();
    harness.detectChanges();
    expect(button.disabled).toBe(false);
    http.verify();
  });

  it('loads the full tracklist for editing and refreshes the tag after saving', async () => {
    const { harness, host, http } = await setup();
    const ref = new DynamicDialogRef();
    const open = vi.spyOn(harness.routeDebugElement!.injector.get(DialogService), 'open').mockReturnValue(ref);
    host.querySelector<HTMLButtonElement>('button[aria-label="Trackliste bearbeiten: Kurz"]')!.click();
    const full = { ...tracklists[0], comment: 'Test' };
    http.expectOne('/api/tracklists/42').flush(full);
    expect(open).toHaveBeenCalledWith(TracklistFormDialogComponent,
      expect.objectContaining({data: {mode: 'edit', tracklist: full}}));
    ref.close({action: 'saved', tracklist: full});
    http.expectOne(url).flush({...tag, tracklists: [{...tracklists[0], tracklistName: 'Neu'}]});
    harness.detectChanges();
    expect(host.querySelector('p-card a')!.textContent).toContain('Neu');
    http.verify();
  });

  async function openConfirmation() {
    const context = await setup(320);
    const { host, harness, http } = context;
    const notify = vi.spyOn(TestBed.inject(MessageService), 'add');
    host.querySelector<HTMLButtonElement>('button[aria-label="Aus Tag entfernen: Kurz"]')!.click();
    harness.detectChanges();
    await harness.fixture.whenStable();
    http.expectNone({ method: 'DELETE', url: url + '/42' });
    expect(document.querySelector('.unlink-message')?.textContent).toContain('Kurz');
    const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('.p-dialog-footer button'));
    const action = (label: string) => buttons.find(button => button.textContent?.trim() === label)!;
    return { ...context, notify, action };
  }

  it('leaves the link untouched when the confirmation is cancelled', async () => {
    const { http, notify, action } = await openConfirmation();
    action('Abbrechen').click();
    expect(notify).not.toHaveBeenCalled();
    http.verify();
  });

  it('keeps the confirmation open after a failed removal', async () => {
    const { harness, http, notify, action } = await openConfirmation();
    action('Aus Tag entfernen').click();
    http.expectOne({ method: 'DELETE', url: url + '/42' }).flush(null, {status: 500, statusText: 'Error'});
    harness.detectChanges();
    await harness.fixture.whenStable();
    expect(document.querySelector('.unlink-message')?.textContent).toContain('Kurz');
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({severity: 'error'}));
    action('Abbrechen').click();
    http.verify();
  });

  it('removes only the confirmed link and reports success after the response', async () => {
    const { harness, host, http, notify, action } = await openConfirmation();
    action('Aus Tag entfernen').click();
    expect(notify).not.toHaveBeenCalled();
    http.expectOne({ method: 'DELETE', url: url + '/42' }).flush(null);
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({
      severity: 'success', detail: expect.stringContaining('Kurz'),
    }));
    http.expectOne(url).flush({...tag, tracklists: tracklists.slice(1), statistics: {...tag.statistics, totalTracklists: 1}});
    harness.detectChanges();
    expect(host.querySelectorAll('p-card')).toHaveLength(1);
    expect(host.querySelector('.metrics dd')!.textContent).toBe('1');
    expect(host.querySelector('.tracklist-count')!.textContent).toContain('1 Trackliste');
    http.verify();
  });
});
