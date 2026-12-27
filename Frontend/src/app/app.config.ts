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

import {
    ApplicationConfig,
    inject, provideAppInitializer,
    LOCALE_ID,
    provideZoneChangeDetection,
} from '@angular/core';
import {provideRouter, TitleStrategy, withComponentInputBinding} from '@angular/router';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideOptimus } from '@openng/optimus-ui/config';
import { glassPreset } from './core/layout/glass-preset';
import { SfwService } from './core/settings/sfw.service';
import { SiteService } from './core/settings/site.service';
import { CurrentAccountService } from './core/auth/current-account.service';
import { ThemeService } from './core/settings/theme.service';

import { routes } from './app.routes';
import {
    provideClientHydration,
    withNoHttpTransferCache,
    withEventReplay,
    withNoIncrementalHydration,
} from '@angular/platform-browser';
import {provideHttpClient, withInterceptors} from '@angular/common/http';
import { MessageService } from '@openng/optimus-ui/api';
import { ChartModule } from '@openng/optimus-ui/chart';
import { provideAppConfig } from './app.providers';
import localeDe from '@angular/common/locales/de';
import { registerLocaleData } from '@angular/common';
import { CustomTitleStrategy } from './core/strategies/CustomTitle/custom-title.strategy';
import {authInterceptor} from './core/interceptors/auth.interceptor';

registerLocaleData(localeDe);

export const appConfig: ApplicationConfig = {
    providers: [
        provideAppInitializer(() => { inject(ThemeService); }),
        provideAppInitializer(() => {
            if (typeof localStorage === 'undefined') return;
            if (localStorage.getItem('token') !== null) {
                localStorage.removeItem('token');
                localStorage.removeItem('username');
            }
            const site = inject(SiteService);
            const account = inject(CurrentAccountService).account;
            const sfw = inject(SfwService);
            return site.initialize().then(() => {
                if (!site.info().maintenance || account()?.roles.includes('ROLE_ADMIN')) return sfw.load();
                return undefined;
            });
        }),
        provideZoneChangeDetection({ eventCoalescing: true }),
        provideRouter(routes, withComponentInputBinding()),
        { provide: TitleStrategy, useClass: CustomTitleStrategy },
        provideClientHydration(withNoHttpTransferCache(), withEventReplay(), withNoIncrementalHydration()),
        provideAnimationsAsync(),
        provideOptimus({
            theme: {
                preset: glassPreset,
                options: { darkModeSelector: '.app-dark' },
            },
            translation: {
                today: 'Heute',
                clear: 'Löschen',
                dayNames: [
                    'Sonntag',
                    'Montag',
                    'Dienstag',
                    'Mittwoch',
                    'Donnerstag',
                    'Freitag',
                    'Samstag',
                ],
                dayNamesShort: ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'],
                dayNamesMin: ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'],
                monthNames: [
                    'Januar',
                    'Februar',
                    'März',
                    'April',
                    'Mai',
                    'Juni',
                    'Juli',
                    'August',
                    'September',
                    'Oktober',
                    'November',
                    'Dezember',
                ],
                monthNamesShort: [
                    'Jan',
                    'Feb',
                    'Mär',
                    'Apr',
                    'Mai',
                    'Jun',
                    'Jul',
                    'Aug',
                    'Sep',
                    'Okt',
                    'Nov',
                    'Dez',
                ],
                firstDayOfWeek: 1,
            },
        }),
        provideHttpClient(
            withInterceptors([authInterceptor])
        ),
        MessageService,
        ChartModule,
        ...provideAppConfig(),
        { provide: LOCALE_ID, useValue: 'de-DE' },
    ],
};
