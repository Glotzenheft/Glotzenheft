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

import { ChangeDetectorRef, Component, computed, effect, DestroyRef, ElementRef, inject, isDevMode, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { fromEvent, merge } from 'rxjs';
import { MenuItem } from '@openng/optimus-ui/api';
import { CurrentAccountService } from '../../auth/current-account.service';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { FullscreenButtonComponent } from './fullscreen-button.component';
import { MenuModule } from '@openng/optimus-ui/menu';
import { AppearanceControlsComponent } from '../../../features/settings/appearance-controls.component';
import { GlobalMediaSearchComponent } from '../../../features/the-movie-db/global-media-search/global-media-search.component';
import { MOBILE_TAB_KEY } from '../../constants/device-preferences';
import { AUTHENTICATION_URLS, EXTERNAL_URLS } from '../../constants/urls.constants';
import { SidebarMenuItem } from '../../models/sidebar.models';
import { MOBILE_NAVIGATION_MAX_WIDTH } from '../../constants/breakpoints';
import { UC_IsSearchBarVisible } from '../../use-cases/user/get-is-search-bar-visible.use-case';
import { UC_LogoutOfAccount } from '../../use-cases/user/log-out-of-account.use-case';
import { SIDEBAR_MAIN_MENU, SIDEBAR_GUEST_MENU, SIDEBAR_OPTION_MENU, SIDEBAR_LEGAL_MENU } from './sidebar.constants';

@Component({
    selector: 'app-sidebar',
    imports: [AppearanceControlsComponent, FullscreenButtonComponent, MenuModule, DialogModule, RouterLink, GlobalMediaSearchComponent],
    providers: [UC_IsSearchBarVisible, UC_LogoutOfAccount],
    templateUrl: './sidebar.component.html',
    styleUrl: './sidebar.component.css',
    host: {
        '[class.side-mode]': 'sideMode()',
        '[class.top-mode]': '!mobile() && !sideMode()',
        '(window:resize)': 'resize()',
        '(keydown.escape)': 'escapeSearch($event)',
    },
})
export class SidebarComponent {
    readonly development = isDevMode();
    private readonly router = inject(Router);
    private readonly logout = inject(UC_LogoutOfAccount);
    private readonly changes = inject(ChangeDetectorRef);
    readonly signedIn = toSignal(inject(UC_IsSearchBarVisible).observe());
    readonly width = signal(typeof window === 'undefined' ? 1280 : window.innerWidth);
    readonly mobile = computed(() => this.width() <= MOBILE_NAVIGATION_MAX_WIDTH);
    readonly headerHidden = signal(false);
    private scrollAnchor = 0;
    readonly sidebar = signal(true);
    readonly sideMode = computed(() => !this.mobile() && this.sidebar());
    readonly density = signal<'labels' | 'icons' | 'overflow'>('labels');
    private readonly available = viewChild<ElementRef<HTMLElement>>('available');
    private readonly measured = viewChild<ElementRef<HTMLElement>>('measured');
    readonly topBarHeight = signal(0);
    readonly searching = signal(false);
    readonly keyboardInset = signal(0);
    readonly choosing = signal(false);
    readonly choices = SIDEBAR_MAIN_MENU.slice(3);
    readonly preferred = signal(this.loadPreference());
    private readonly adminLink: SidebarMenuItem = {label:'Administration', icon:'pi pi-shield', routerLink:'admin'};
    readonly destinations = computed(() => {
        if (!this.signedIn()) return SIDEBAR_GUEST_MENU;
        return this.profile()?.roles.includes('ROLE_ADMIN') ? [...SIDEBAR_MAIN_MENU, this.adminLink] : SIDEBAR_MAIN_MENU;
    });
    readonly active = computed(() => {
        this.router.lastSuccessfulNavigation();
        return [...this.destinations(), ...SIDEBAR_LEGAL_MENU, ...SIDEBAR_OPTION_MENU].find(item =>
            item.routerLink && this.router.isActive('/' + item.routerLink, {
                paths: 'subset', queryParams: 'ignored', fragment: 'ignored', matrixParams: 'ignored',
            }));
    });
    readonly visibleLinks = computed(() => {
        const links = this.destinations();
        if (this.mobile() && this.signedIn()) return [...links.slice(0, 3), this.preferred()];
        if (!this.sidebar() && !this.mobile() && this.density() === 'overflow') {
            return [links.find(item => item === this.active()) ?? links[0]];
        }
        return links;
    });

    private readonly profile = inject(CurrentAccountService).account;
    readonly accountMenu = computed(() => {
        const items = (this.signedIn() ? SIDEBAR_OPTION_MENU : SIDEBAR_GUEST_MENU).map(item => this.menuItem(item));
        if (this.signedIn() && this.profile()?.roles.includes('ROLE_ADMIN')) {
            return items.filter(item => item.routerLink !== '/' + AUTHENTICATION_URLS.deleteAccount);
        }
        return items;
    });
    readonly websiteMenu = computed(() => SIDEBAR_LEGAL_MENU.map(item => this.menuItem(item)));
    readonly moreMenu = computed(() => {
        const more = this.destinations().filter(item => !this.visibleLinks().includes(item)).map(item => this.menuItem(item));
        if (this.mobile() && this.signedIn()) {
            more.push({ label: 'Tableiste anpassen', icon: 'pi pi-pencil', command: () => this.choosing.set(true) });
        }
        return [
            ...(more.length ? [{ label: 'Weitere Bereiche', items: more }] : []),
            { label: 'Konto', items: this.accountMenu() },
            { label: 'Über diese Website', items: this.websiteMenu() },
        ];
    });

    private readonly search = viewChild(GlobalMediaSearchComponent);
    private readonly opener = viewChild<ElementRef<HTMLButtonElement>>('opener');
    private holdTimer?: ReturnType<typeof setTimeout>;
    private held = false;

    constructor() {
        effect(onCleanup => {
            const available = this.available()?.nativeElement;
            const measured = this.measured()?.nativeElement;
            const current = this.active();
            if (!available || !measured) return;
            const bar = available.parentElement!;
            const host = bar.parentElement!;
            const observer = new ResizeObserver(() => {
                // The centered bar can grow into the free space on either side.
                this.topBarHeight.set(bar.offsetHeight);
                const space = available.clientWidth + host.clientWidth - bar.offsetWidth;
                const tabs = Array.from(measured.children) as HTMLElement[];
                const gap = parseFloat(getComputedStyle(measured).columnGap);
                const iconWidth = parseFloat(getComputedStyle(measured).fontSize) * 2.75;
                const compactWidth = tabs.reduce((sum, tab) =>
                    sum + (tab.dataset['route'] === current?.routerLink ? tab.offsetWidth : iconWidth),
                    Math.max(0, tabs.length - 1) * gap);
                if (measured.offsetWidth <= space) this.density.set('labels');
                else this.density.set(compactWidth <= space ? 'icons' : 'overflow');
            });
            observer.observe(bar);
            observer.observe(host);
            observer.observe(available);
            observer.observe(measured);
            onCleanup(() => observer.disconnect());
        });
        const viewport = typeof window !== 'undefined' && window.visualViewport;
        if (viewport) {
            const updateInset = () => this.keyboardInset.set(Math.max(0,
                window.innerHeight - viewport.height - viewport.offsetTop));
            merge(fromEvent(viewport, 'resize'), fromEvent(viewport, 'scroll'))
                .pipe(takeUntilDestroyed()).subscribe(updateInset);
            updateInset();
        }
        inject(DestroyRef).onDestroy(() => this.cancelHold());
    }

    resize(): void {
        this.width.set(window.innerWidth);
        if (!this.mobile()) {
            this.headerHidden.set(false);
            this.scrollAnchor = 0;
        }
    }

    onContentScroll(content: HTMLElement): void {
        if (!this.mobile()) return;
        const top = Math.max(0, Math.min(content.scrollTop, content.scrollHeight - content.clientHeight));
        // Measure from the last change of direction, including slow, small swipes.
        this.scrollAnchor = this.headerHidden()
            ? Math.max(this.scrollAnchor, top)
            : Math.min(this.scrollAnchor, top);
        if (top === 0 || Math.abs(top - this.scrollAnchor) >= 16) {
            this.headerHidden.set(top > this.scrollAnchor);
            this.scrollAnchor = top;
        }
    }

    toggleSearch(open: boolean): void {
        this.searching.set(open);
        this.changes.detectChanges();
        if (open) this.search()?.focus();
        else this.opener()?.nativeElement.focus({ preventScroll: true });
    }

    escapeSearch(event: Event): void {
        if (this.searching() && !this.choosing() && (event.target as Element).closest('.nav-bar, .search-row')) {
            this.toggleSearch(false);
        }
    }

    dismissMobileMenu(event: Event, menu: HTMLElement): void {
        if ((event.target as Element).closest('[role="menuitem"]')) menu.hidePopover();
    }

    startHold(event: PointerEvent): void {
        this.cancelHold();
        this.held = false;
        if (!event.isPrimary || event.button !== 0) return;
        this.holdTimer = setTimeout(() => {
            this.held = true;
            this.choosing.set(true);
        }, 550);
    }

    cancelHold(): void { clearTimeout(this.holdTimer); }

    activatePreferred(event: MouseEvent): void {
        if (!this.held || event.detail === 0) void this.router.navigateByUrl('/' + this.preferred().routerLink);
        this.held = false;
    }

    selectTab(item: SidebarMenuItem): void {
        this.preferred.set(item);
        try { localStorage.setItem(MOBILE_TAB_KEY, item.routerLink!); } catch { /* Storage unavailable. */ }
        this.choosing.set(false);
    }

    private loadPreference(): SidebarMenuItem {
        try {
            const route = localStorage.getItem(MOBILE_TAB_KEY);
            return this.choices.find(item => item.routerLink === route) ?? this.choices[0];
        } catch { return this.choices[0]; }
    }

    private menuItem(item: SidebarMenuItem): MenuItem {
        const entry: MenuItem = { label: item.label, icon: item.icon };
        if (item.routerLink) entry.routerLink = '/' + item.routerLink;
        if (item === this.active()) entry.icon = 'pi pi-check';
        if (item.action === 'openGitHub') {
            entry.url = EXTERNAL_URLS.gitHubRepo;
            entry.target = '_blank';
        }
        if (item.action === 'logout') entry.command = async () => {
            this.searching.set(false);
            if (!await this.logout.endSession()) return;
            void this.router.navigateByUrl('/' + AUTHENTICATION_URLS.logIn);
        };
        return entry;
    }
}
