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

import { By } from '@angular/platform-browser';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { page } from 'vitest/browser';
import { provideAppTesting } from '../testing/app-test-providers';
import { SettingsService } from './core/settings/settings.service';
import { AppComponent } from './app.component';
import { FeatureAreaComponent } from './shared/feature-area.component';
import { MediaDetailComponent } from './features/the-movie-db/media/components/media-detail/media-detail.component';
import { MediaDetailService } from './features/the-movie-db/media/services/media-detail.service';
import { provideOptimus } from '@openng/optimus-ui/config';
import { glassPreset } from './core/layout/glass-preset';
import { MEDIA_DETAIL_ROUTES } from './features/the-movie-db/media/components/media-detail/media-detail.routes';
import {
    createMediaDetailResponse,
    createSeriesMedia,
    createSeriesSeason,
    createSeriesTracklist,
} from './features/the-movie-db/media/testing/media-detail.fixtures';

async function renderMovie(media: ReturnType<typeof createMediaDetailResponse>) {
    await TestBed.configureTestingModule({
        imports: [AppComponent],
        providers: [
            ...provideAppTesting(),
            provideOptimus({ theme: { preset: glassPreset } }),
            provideRouter(
                [{ path: 'media', component: FeatureAreaComponent, children: [
                    { path: ':mediaType/:mediaId', component: MediaDetailComponent },
                ] }],
                withComponentInputBinding(),
            ),
            { provide: MediaDetailService, useValue: { getMedia: () => of(media) } },
        ],
    }).compileComponents();

    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/media/movie/10');
    fixture.detectChanges();

    return fixture;
}

it('withholds both poster and backdrop previews until reveal', async () => {
    const fixture = await renderMovie(createMediaDetailResponse([], {
        backdropPath: '/fixture.jpg', posterPath: '/poster.jpg', adult: true,
    }));
    TestBed.inject(SettingsService).updateContent({ imageMode: 'cover' });
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('.media-detail-backdrop, .backdrop-preview-trigger, .media-detail-meta-poster img')).toBeNull();
    host.querySelector<HTMLButtonElement>('app-image-cover button')!.click();
    fixture.detectChanges();
    expect(host.querySelector('.media-detail-backdrop')).not.toBeNull();
    expect(host.querySelector('.media-detail-meta-poster img')).not.toBeNull();
});

it.each([375, 1440])('scrolls the routed content back to the top at %i px', async (width) => {
    await page.viewport(width, 812);
    const fixture = await renderMovie(createMediaDetailResponse([]));
    fixture.detectChanges();
    const content = fixture.nativeElement.querySelector('.content') as HTMLElement;
    const spacer = document.createElement('div');
    spacer.style.height = '2000px';
    content.prepend(spacer);
    const button = () => content.querySelector<HTMLButtonElement>('p-scrolltop button');
    expect(button()).toBeNull();

    content.scrollTop = 500;
    expect(content.scrollTop).toBe(500);
    await vi.waitFor(() => {
        fixture.detectChanges();
        expect(button()).toBeTruthy();
    });
    expect(button()!.getAttribute('aria-label')).toBe('Nach oben');
    const style = getComputedStyle(button()!);
    expect(style.backdropFilter).toContain('blur(');
    expect(style.backgroundImage).toContain('linear-gradient');
    expect(style.boxShadow).toContain('inset');
    const rect = button()!.getBoundingClientRect();
    expect(rect.right).toBeLessThan(width);
    expect(rect.bottom).toBeLessThanOrEqual(width === 375 ? 740 : 812);
    expect(rect.top).toBeGreaterThan(600);
    expect(button()!.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))).toBe(true);
    button()!.click();
    await vi.waitFor(() => expect(content.scrollTop).toBe(0));
});

it.each([900, 1440])('aligns the poster and info panel with the sidebar at %i px', async (width) => {
    await page.viewport(width, 900);
    const media = createMediaDetailResponse([], { backdropPath: '/fixture.jpg' });
    const fixture = await renderMovie(media);
    const root: HTMLElement = fixture.nativeElement;
    const shell = root.querySelector('.appwrapper')!.getBoundingClientRect();
    const content = root.querySelector<HTMLElement>('.content')!;
    const sidebar = root.querySelector('.rail')!;
    const backdrop = root.querySelector('.media-detail-backdrop')!;
    const title = root.querySelector('.media-detail-header')!;

    const actions = title.querySelector('.action-tile')!;
    const buttons = actions.querySelectorAll('button');
    expect(buttons.length).toBe(3);
    expect(getComputedStyle(actions).backgroundImage).toBe(
        getComputedStyle(sidebar.querySelector('.action-tile')!).backgroundImage,
    );
    const metadata = root.querySelector('.media-detail-meta-container')!;
    const panel = metadata.querySelector('.media-detail-panel-carousel')!;
    const poster = metadata.querySelector('.media-detail-meta-poster')!;
    expect(panel.contains(title)).toBe(true);
    expect(root.querySelectorAll('.media-detail-header').length).toBe(1);
    expect(panel.getBoundingClientRect().top).toBeCloseTo(sidebar.getBoundingClientRect().top);
    expect(poster.getBoundingClientRect().top).toBeCloseTo(sidebar.getBoundingClientRect().top);
    for (const selector of ['.media-detail-panel-carousel', '.media-detail-bar-container']) {
        const style = getComputedStyle(metadata.querySelector(selector)!);
        expect(style.getPropertyValue('--glass-filter').trim()).toBe(
            style.getPropertyValue('--glass-backdrop-filter').trim(),
        );
    }
    const spacer = document.createElement('div');
    spacer.style.height = '1500px';
    content.append(spacer);
    expect(content.scrollHeight).toBeGreaterThan(content.clientHeight);
    const before = backdrop.getBoundingClientRect();
    const effects = () => {
        const style = getComputedStyle(backdrop);
        return [style.backgroundImage, style.backgroundSize, style.backgroundPosition, style.maskImage];
    };
    const originalEffects = effects();
    const toggle = buttons[1].getBoundingClientRect();
    const x = toggle.left + toggle.width / 2;
    const y = toggle.top + toggle.height / 2;
    buttons[1].click();
    fixture.detectChanges();
    expect(document.elementFromPoint(30, 100)).toBe(backdrop);
    expect(backdrop.getBoundingClientRect().toJSON()).toEqual(before.toJSON());
    expect(effects()).toEqual(originalEffects);
    expect(buttons[1].contains(document.elementFromPoint(x, y))).toBe(true);
    buttons[1].click();
    fixture.detectChanges();
    expect(getComputedStyle(backdrop).zIndex).toBe('-1');

    actions.querySelectorAll('button')[2].click();
    fixture.detectChanges();
    expect(title.querySelector('h1')!.textContent).toContain('Original movie');

    expect(getComputedStyle(sidebar).backgroundImage).not.toBe('none');
    expect(getComputedStyle(sidebar).borderLeftStyle).toBe('solid');
    expect(getComputedStyle(backdrop).backgroundImage).toContain('/fixture.jpg');
    expect(backdrop.getBoundingClientRect().left).toBe(shell.left);
    expect(backdrop.getBoundingClientRect().width).toBe(content.clientWidth);
    expect(title.getBoundingClientRect().left).toBeGreaterThan(
        sidebar.getBoundingClientRect().right,
    );
    expect(content.scrollWidth).toBe(content.clientWidth);
});

async function renderExpandedSeason(adult = false) {
    const media = createSeriesMedia(
        [createSeriesTracklist()],
        [createSeriesSeason({ overview: 'Eine lange Beschreibung. '.repeat(60) })],
    );
    media.media.backdropPath = '/fixture.jpg';
    media.media.adult = adult;
    if (adult) {
        for (const episode of media.media.seasons[0].episodes) episode.stillPath = '/episode.jpg';
    }
    await TestBed.configureTestingModule({
        imports: [AppComponent],
        providers: [
            ...provideAppTesting(),
            provideOptimus({ theme: { preset: glassPreset } }),
            provideRouter(
                [{ path: 'media', component: FeatureAreaComponent, children: [
                    { path: ':mediaType/:mediaId', children: MEDIA_DETAIL_ROUTES },
                ] }],
                withComponentInputBinding(),
            ),
            { provide: MediaDetailService, useValue: { getMedia: () => of(media) } },
        ],
    }).compileComponents();

    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/media/tv/11/tracklists');
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLElement>('p-accordion-header')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, root };
}

it.each([850, 851])('keeps selected navigation and tab labels white in dark mode at %i px', async width => {
    await page.viewport(width, 850);
    const { root } = await renderExpandedSeason();
    // Media details have no matching navigation entry. Style a real destination as selected.
    const destination = root.querySelector<HTMLElement>('.nav-bar .links .destination')!;
    destination.classList.add('active');
    const tab = root.querySelector<HTMLElement>('.p-tablist .p-tab-active')!;
    const html = document.documentElement;
    const wasDark = html.classList.contains('app-dark');
    try {
        for (const dark of [true, false]) {
            html.classList.toggle('app-dark', dark);
            // Check the final theme color even when Chromium throttles background test frames.
            for (const animation of tab.getAnimations()) {
                if (animation instanceof CSSTransition && animation.transitionProperty === 'color') animation.finish();
            }
            const expected = dark ? 'rgb(255, 255, 255)' : 'rgb(4, 37, 30)';
            await vi.waitFor(() => {
                expect(getComputedStyle(destination).color).toBe(expected);
                expect(getComputedStyle(tab).color).toBe(expected);
            });
        }
    } finally {
        html.classList.toggle('app-dark', wasDark);
    }
});

it('keeps the expanded season and scrollbar in place during backdrop preview', async () => {
    await page.viewport(1280, 650);
    const { fixture, root } = await renderExpandedSeason();
    await new Promise(requestAnimationFrame);
    const animations = root.querySelector('p-accordion')!.getAnimations({ subtree: true });
    await Promise.allSettled(animations.map(animation => animation.finished));
    const content = root.querySelector<HTMLElement>('.content')!;
    const backdrop = root.querySelector('.media-detail-backdrop')!;
    const buttons = root.querySelectorAll<HTMLButtonElement>('.media-detail-title-actions button');
    expect(content.scrollHeight).toBeGreaterThan(content.clientHeight);
    const layout = () => [content.clientWidth, content.scrollHeight, content.scrollTop, backdrop.getBoundingClientRect().toJSON()];
    const before = layout();
    buttons[1].click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(layout()).toEqual(before);
    expect(document.elementFromPoint(30, 100)).toBe(backdrop);
    const imageButtons = root.querySelectorAll<HTMLButtonElement>('.media-detail-title-actions button');
    expect(imageButtons).toHaveLength(3);
    for (const button of imageButtons) {
        const rect = button.getBoundingClientRect();
        expect(button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))).toBe(true);
    }
    const style = getComputedStyle(backdrop);
    const original = [style.backgroundImage, style.maskImage];
    const actions = root.querySelector('.media-detail-title-actions')!;
    const beforeLook = actions.getBoundingClientRect();
    const clickAction = (index: number) => {
        imageButtons[index].click();
        fixture.detectChanges();
    };
    clickAction(0);
    expect(style.maskImage).toBe('none');
    expect(style.backgroundImage).toContain('none, url(');
    expect(style.backgroundSize).toContain('cover');
    clickAction(2);
    expect(style.filter).toContain('grayscale');
    expect(style.maskImage).toBe('none');
    clickAction(0);
    expect([style.backgroundImage, style.maskImage]).toEqual(original);
    const status = root.querySelector('.film-look-status')!;
    expect(status.textContent).toContain('Film noir');
    for (const [name, filter] of [
        ['Vintage', 'sepia'],
        ['Neon', 'hue-rotate'],
        ['Goldene Stunde', 'sepia'],
        ['Blaue Stunde', 'hue-rotate'],
        ['Technicolor', 'saturate'],
        ['Stummfilm', 'grayscale'],
        ['Matrix', 'hue-rotate'],
        ['Originalfarben', 'none'],
    ]) {
        clickAction(2);
        expect(style.filter).toContain(filter);
        expect(status.textContent?.trim()).toBe(name);
        const label = status.getBoundingClientRect();
        expect(label.top).toBeGreaterThan(beforeLook.bottom);
        expect(label.left + label.width / 2).toBeCloseTo(beforeLook.left + beforeLook.width / 2, 1);
        expect(label.right).toBeLessThanOrEqual(content.clientWidth);
        expect(actions.getBoundingClientRect().toJSON()).toEqual(beforeLook.toJSON());
    }
    await vi.waitFor(() => {
        fixture.detectChanges();
        expect(status.textContent?.trim()).toBe('');
    }, { timeout: 2500 });
    clickAction(0);
    clickAction(2);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(getComputedStyle(backdrop).zIndex).toBe('-1');
    expect(style.filter).toBe('none');
    expect([style.backgroundImage, style.maskImage]).toEqual(original);
    expect(layout()).toEqual(before);
});

it('hides an adult episode still until explicitly revealed in the season list', async () => {
    const { fixture, root } = await renderExpandedSeason(true);
    TestBed.inject(SettingsService).updateContent({ imageMode: 'cover' });
    root.querySelector<HTMLButtonElement>('.episode-title-container')!.click();
    fixture.detectChanges();
    await vi.waitFor(() => expect(document.querySelector('.episode-details-image')).toBeTruthy());
    const container = document.querySelector('.episode-details-image')!;
    expect(container.querySelector('img, p-image')).toBeNull();
    container.querySelector<HTMLButtonElement>('app-image-cover button')!.click();
    fixture.detectChanges();
    expect(container.querySelector('p-image')).not.toBeNull();
});

it('keeps long season details and mobile tabs scrollable within the page', async () => {
    await page.viewport(375, 812);
    const { root } = await renderExpandedSeason();
    expect(root.querySelector('.backdrop-preview-trigger')!.getClientRects().length).toBe(0);
    const content = root.querySelector<HTMLElement>('.content')!;
    const tabs = root.querySelector<HTMLElement>('.p-tablist-viewport')!;
    const panel = root
        .querySelector('.season-page-season-information-area')!
        .closest<HTMLElement>('.p-panel-content')!;

    expect(content.scrollWidth).toBe(content.clientWidth);
    expect(getComputedStyle(root.querySelector('.media-detail-backdrop')!).backgroundImage)
        .toContain('/w780/fixture.jpg');
    expect(tabs.scrollWidth).toBeGreaterThan(tabs.clientWidth);
    expect(getComputedStyle(panel).overflowY).toBe('auto');
    panel.scrollTop = 100;
    expect(panel.scrollTop).toBeGreaterThan(0);
    expect(panel.getBoundingClientRect().bottom).toBeLessThanOrEqual(
        root.querySelector('.season-page-action-bar')!.getBoundingClientRect().top,
    );
});

it.each([375, 1440])('expands a truncated title with its tagline at %i px', async (width) => {
    await page.viewport(width, 900);
    const name = 'Ein außergewöhnlich langer Filmtitel mit vielen Worten '.repeat(3).trim();
    const tagline = 'Los!';
    const media = createMediaDetailResponse([], { name, originalName: 'Film', tagline });
    const fixture = await renderMovie(media);
    const root: HTMLElement = fixture.nativeElement;
    const panel = root.querySelector('.media-detail-panel-carousel')!;
    const content = root.querySelector<HTMLElement>('.content')!;
    const heading = panel.querySelector('h1')!;
    await vi.waitFor(() => {
        fixture.detectChanges();
        expect(heading.querySelector('button')).toBeTruthy();
    });
    const toggle = heading.querySelector('button')!;
    const height = panel.getBoundingClientRect().height;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    toggle.dispatchEvent(new MouseEvent('mouseenter'));
    await vi.waitFor(() => expect(document.querySelector('.p-tooltip-text')?.textContent)
        .toBe(name + ' – ' + tagline));
    toggle.dispatchEvent(new MouseEvent('mouseleave'));
    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.querySelector('em')?.textContent).toBe(tagline);
    expect(content.scrollWidth).toBe(content.clientWidth);
    if (width > 850) expect(panel.getBoundingClientRect().height).toBe(height);
    if (width < 560) {
        expect(heading.getBoundingClientRect().bottom).toBeLessThanOrEqual(
            panel.querySelector('.action-tile')!.getBoundingClientRect().top,
        );
    }
    const detail = fixture.debugElement.query(By.directive(MediaDetailComponent))
        .injector.get(MediaDetailComponent);
    const copy = vi.spyOn(detail, 'copyTitle').mockResolvedValue();
    panel.querySelector<HTMLButtonElement>('.media-detail-title-copy-button button')!.click();
    expect(copy).toHaveBeenCalledWith(name);
    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    panel.querySelector<HTMLButtonElement>('.media-detail-title-toggle-button button')!.click();
    fixture.detectChanges();
    await vi.waitFor(() => {
        fixture.detectChanges();
        expect(heading.querySelector('button')).toBeNull();
    });
    expect(heading.textContent?.trim()).toBe('Film – ' + tagline);
});

it.each([900, 1440])('keeps the desktop chevron in place and shows the full tagline at %i px', async (width) => {
    await page.viewport(width, 900);
    const media = createMediaDetailResponse([], {
        name: 'Kurztitel',
        description: 'Eine sehr lange Handlung. '.repeat(120),
        tagline: 'Eine lange Tagline mit vielen Worten und einem überraschenden Ende. '.repeat(2),
    });
    const fixture = await renderMovie(media);
    const root: HTMLElement = fixture.nativeElement;
    await vi.waitFor(() => {
        fixture.detectChanges();
        expect(root.querySelector('h1 button')).toBeTruthy();
    });
    const toggle = root.querySelector<HTMLButtonElement>('h1 button')!;
    const arrow = toggle.querySelector<HTMLElement>('.pi')!;
    const info = root.querySelector('.media-detail-meta-content-container')!;
    expect(info.getBoundingClientRect().height).toBeCloseTo(400);
    const left = arrow.offsetLeft;
    toggle.click();
    fixture.detectChanges();

    const text = toggle.querySelector<HTMLElement>('.title-text')!;
    const description = root.querySelector<HTMLElement>('.media-detail-description')!;
    expect(description.clientHeight).toBeGreaterThan(0);
    expect(description.scrollHeight).toBeGreaterThan(description.clientHeight);
    expect(arrow.offsetLeft).toBe(left);
    expect(text.scrollHeight).toBeLessThanOrEqual(text.clientHeight + 1);
    expect(text.scrollWidth).toBeLessThanOrEqual(text.clientWidth + 1);
    expect(getComputedStyle(text).overflowY).toBe('visible');
    expect(root.querySelector('.media-detail-panel-carousel')!.getBoundingClientRect().bottom)
        .toBeLessThanOrEqual(root.querySelector('.media-detail-bar-container')!.getBoundingClientRect().top);
});
