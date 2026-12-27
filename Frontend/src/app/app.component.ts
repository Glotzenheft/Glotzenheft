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

import { SessionNoticeService } from './core/auth/session-notice.service';
import { SiteService } from './core/settings/site.service';
import { CurrentAccountService } from './core/auth/current-account.service';
import { AUTHENTICATION_URLS } from './core/constants/urls.constants';
import { UC_LogoutOfAccount } from './core/use-cases/user/log-out-of-account.use-case';
import { sessionHint } from './core/auth/session-hint';
import { AfterViewInit, ChangeDetectionStrategy, Component, OnDestroy, OnInit, viewChild } from '@angular/core';
import { SfwService } from './core/settings/sfw.service';
import { SettingsService } from './core/settings/settings.service';
import { ACCOUNT_HINT_KEY } from './shared/variables/local-storage-keys';
import { CONTENT_SETTINGS_PREFIX } from './core/constants/device-preferences';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { Subscription } from 'rxjs';
import { ScrollTop } from '@openng/optimus-ui/scrolltop';
import { ToastModule } from '@openng/optimus-ui/toast';
import { MessageService } from '@openng/optimus-ui/api';
import { getMessageObject } from './shared/variables/message-vars';
import { UC_GetShowToast } from './core/use-cases/auth/get-show-toast.use-case';
import { SidebarComponent} from "./core/layout/sidebar/sidebar.component";

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-root',
    host: { '(window:storage)': 'onStorageChange($event)', '(document:visibilitychange)': 'checkSite()' },
    imports: [
        RouterOutlet,
        RouterLink,
        ScrollTop,
        ToastModule,
        SidebarComponent
    ],
    templateUrl: './app.component.html',
    styleUrl: './app.component.css',
    providers: [UC_GetShowToast, UC_LogoutOfAccount],
})
export class AppComponent implements OnInit, AfterViewInit, OnDestroy {
    public toastSubscription!: Subscription;
    readonly navigation = viewChild(SidebarComponent);

    constructor(
        private readonly notice: SessionNoticeService,
        readonly site: SiteService,
        readonly profile: CurrentAccountService,
        readonly router: Router,
        readonly logout: UC_LogoutOfAccount,
        private readonly settings: SettingsService,
        private readonly sfw: SfwService,
        public messageService: MessageService,
        public getShowToastUseCase: UC_GetShowToast,
    ) {}

    ngAfterViewInit(): void {
        queueMicrotask(() => this.notice.mounted());
    }

    checkSite(): void {
        if (!document.hidden) void this.site.refresh();
    }

    loginPage(): boolean {
        const url = this.router.lastSuccessfulNavigation()?.finalUrl;
        return url?.root.children['primary']?.segments.map(s => s.path).join('/') === AUTHENTICATION_URLS.logIn;
    }

    protected onStorageChange({ key, oldValue, newValue }: StorageEvent): void {
        if (key === ACCOUNT_HINT_KEY && oldValue && !newValue && !sessionHint()) {
            this.notice.beforeTabReload();
        }
        const accountChange = key === null || key === ACCOUNT_HINT_KEY;
        if (accountChange || key.startsWith(CONTENT_SETTINGS_PREFIX)) this.settings.reloadContent();
        // Recreate routed views and overlays only when their account or visibility has changed.
        if (accountChange || this.sfw.isNotification(key)) this.sfw.refreshTab();
    }

    ngOnInit(): void {
        this.toastSubscription = this.getShowToastUseCase
            .observe()
            .subscribe((show: boolean) => {
                if (show) {
                    this.messageService.add(
                        getMessageObject(
                            'error',
                            'Kein Zugriff',
                            'Bitte melde dich an, um Zugriff zu erhalten.',
                        ),
                    );
                }
            });
    }

    ngOnDestroy(): void {
        this.toastSubscription?.unsubscribe();
    }
}
