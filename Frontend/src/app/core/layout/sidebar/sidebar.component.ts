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

import { ChangeDetectionStrategy, Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NavigationEnd, Router } from '@angular/router';
import { filter, Subscription } from 'rxjs';
import { MenuModule } from '@openng/optimus-ui/menu';
import { MenuItem } from '@openng/optimus-ui/api';
import { TooltipModule } from '@openng/optimus-ui/tooltip';

import {
    SIDEBAR_MAIN_MENU,
    SIDEBAR_LEGAL_MENU,
    SIDEBAR_OPTION_MENU,
    SIDEBAR_GUEST_MENU,
} from './sidebar.constants';
import { SidebarMenuItem } from '../../models/sidebar.models';
import { UC_IsSearchBarVisible } from '../../use-cases/user/get-is-search-bar-visible.use-case';
import { UC_LogoutOfAccount } from '../../use-cases/user/log-out-of-account.use-case';
import {AppAction} from '../../constants/actions.constants';
import {EXTERNAL_URLS} from '../../constants/urls.constants';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-sidebar',
    imports: [CommonModule, MenuModule, TooltipModule],
    standalone: true,
    templateUrl: './sidebar.component.html',
    styleUrl: './sidebar.component.css',
    providers: [UC_IsSearchBarVisible, UC_LogoutOfAccount],
})
export class SidebarComponent implements OnInit, OnDestroy {
    public isLoggedIn: boolean = false;
    public isSidebarOpen: boolean = window.innerWidth > 850;

    public mainMenuItems: MenuItem[] = [];
    public optionsPopupItems: MenuItem[] = [];
    public footerMenuItems: MenuItem[] = [];
    public collapsedMainMenuItems: MenuItem[] = [];

    private routerSubscription: Subscription | undefined;
    private authSubscription: Subscription | undefined;

    constructor(
        private router: Router,
        private isSearchBarVisibleUseCase: UC_IsSearchBarVisible,
        private logoutUseCase: UC_LogoutOfAccount,
    ) {}

    ngOnInit() {
        this.authSubscription = this.isSearchBarVisibleUseCase
            .observe()
            .subscribe((status: boolean) => {
                this.isLoggedIn = status;
                this.rebuildMenuItems();
            });

        this.routerSubscription = this.router.events
            .pipe(filter((event) => event instanceof NavigationEnd))
            .subscribe(() => {
                this.rebuildMenuItems();
            });

        this.rebuildMenuItems();
    }

    ngOnDestroy() {
        this.routerSubscription?.unsubscribe();
        this.authSubscription?.unsubscribe();
    }

    public setSidebarOpen(newValue: boolean): void {
        this.isSidebarOpen = newValue;
    }

    private rebuildMenuItems = (): void => {
        const mainSource = this.isLoggedIn ? SIDEBAR_MAIN_MENU : SIDEBAR_GUEST_MENU;

        this.mainMenuItems = this.mapSidebarItems(mainSource);
        this.collapsedMainMenuItems = this.mapSidebarItems(mainSource, true);

        this.optionsPopupItems = this.isLoggedIn
            ? SIDEBAR_OPTION_MENU.map((item) =>
                item.action === 'logout'
                    ? {
                        label: item.label,
                        icon: item.icon,
                        command: () => {
                            this.logoutUseCase.execute();
                        },
                    }
                    : this.mapToMenuItem(item),
            )
            : this.mapSidebarItems(SIDEBAR_GUEST_MENU);

        this.footerMenuItems = this.mapSidebarItems(SIDEBAR_LEGAL_MENU);
    };

    private mapSidebarItems(items: SidebarMenuItem[], withTooltip: boolean = false): MenuItem[] {
        return items.map((item) => this.mapToMenuItem(item, withTooltip));
    }

    private mapToMenuItem(item: SidebarMenuItem, withTooltip: boolean = false): MenuItem {
        const menuItem: MenuItem = {
            label: withTooltip ? undefined : item.label,
            icon: item.icon,
            tooltip: withTooltip ? item.label : undefined,
            styleClass: withTooltip ? 'icon-only-menu-item' : ''
        };

        if (item.action) {
            menuItem.command = () => this.handleAction(item.action!);
        }
        else if (item.routerLink) {
            menuItem.routerLink = [item.routerLink];

            if (!withTooltip
                && this.router.isActive(item.routerLink, { paths: 'subset', queryParams: 'ignored', fragment: 'ignored', matrixParams: 'ignored' })
            ) {
                menuItem.styleClass = 'active-sidebar-menu';
            }
        }

        return menuItem;
    }

    private handleAction(action: AppAction): void {
        switch (action) {
            case 'logout':
                this.logoutUseCase.execute();
                break;
            case 'openGitHub':
                const win = window.open(EXTERNAL_URLS.gitHubRepo, '_blank', 'noopener,noreferrer');
                win?.focus();
                break;
        }
    }
}
