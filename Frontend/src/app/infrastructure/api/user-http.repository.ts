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

import { SfwService } from '../../core/settings/sfw.service';
import { SettingsService } from '../../core/settings/settings.service';
import { clearAccountData } from '../../core/constants/device-preferences';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Inject, Injectable, PLATFORM_ID } from '@angular/core';
import {
    BehaviorSubject,
    firstValueFrom,
    catchError,
    Observable,
    shareReplay,
    tap,
    throwError,
} from 'rxjs';
import { isPlatformBrowser } from '@angular/common';
import { MessageService } from '@openng/optimus-ui/api';
import { Router } from '@angular/router';
import { CurrentAccountService } from '../../core/auth/current-account.service';
import { ACCOUNT_HINT_KEY } from '../../shared/variables/local-storage-keys';
import { isUserLoggedIn, sessionHint } from '../../core/auth/session-hint';
import {
    LoginAndMessageResponse,
    LoginCredentials,
    RegisterCredentials,
    RegistrationConfirmation,
    RegistrationResponse,
    ResetPasswordCredentials,
} from '../../shared/interfaces/login';
import {
    ROUTE_DELETE_USER_ACCOUNT,
    ROUTE_LOGIN,
    ROUTE_REGISTER,
    ROUTE_RESET_PASSWORD,
    ROUTE_STATISTIC_GET_WATCHTIME_PER_DAY,
    ROUTE_STATISTICS_GET_USER_RATINGS,
} from '../../shared/variables/api-routes';
import {
    ERR_OBJECT_INVALID_AUTHENTICATION,
    getMessageObject,
} from '../../shared/variables/message-vars';
import { ROUTES_LIST } from '../../shared/variables/routes-list';
import {
    RatingStatistic,
    WatchTimeStatistic,
} from '../../shared/statistic-interfaces';
import { DeleteUserRequest } from '../../shared/interfaces/user-interfaces';
import { I_UserRepository } from '../../core/interfaces/user.repository';

@Injectable({
    providedIn: 'root',
})
export class R_UserHTTP implements I_UserRepository {
    private isSearchBarVisible: BehaviorSubject<boolean> =
        new BehaviorSubject<boolean>(isUserLoggedIn());
    public isSearchBarVisible$: Observable<boolean> =
        this.isSearchBarVisible.asObservable();

    private visibleUserName: BehaviorSubject<string> =
        new BehaviorSubject<string>('');
    public visibleUserName$: Observable<string> =
        this.visibleUserName.asObservable();

    constructor(
        private readonly currentAccount: CurrentAccountService,
        private readonly settings: SettingsService,
        private readonly sfw: SfwService,
        private http: HttpClient,
        @Inject(PLATFORM_ID) private platformId: Object,
        private messageService: MessageService,
        private router: Router,
    ) {}

    // functions -----------------------------------------------------------------------
    loginIntoAccount = (loginData: LoginCredentials): Observable<LoginAndMessageResponse> =>
        this.http.post<LoginAndMessageResponse>(ROUTE_LOGIN + ('challenge' in loginData ? '/mfa' :
            'credential' in loginData ? '/passkey' : ''), loginData).pipe(
            tap(result => {
                if ('id' in result) this.rememberAccount(result.id, result.username);
            }),
        );

    rememberAccount(id: number, username: string): void {
        this.currentAccount.account.set(null);
        clearAccountData();
        // This random suffix distinguishes consecutive logins, including to the same account.
        localStorage.setItem(ACCOUNT_HINT_KEY, id + '.' + crypto.randomUUID());
        localStorage.setItem('username', username);
        this.settings.reloadContent();
        this.isSearchBarVisible.next(true);
        this.visibleUserName.next(username);
    }

    async endSession(): Promise<boolean> {
        const hint = sessionHint();
        try {
            await firstValueFrom(this.http.post('/api/logout', {}, { timeout: 8000 }));
        } catch (error) {
            if (!(error instanceof HttpErrorResponse && error.status === 401)) {
                this.messageService.add(getMessageObject('error', 'Abmeldung fehlgeschlagen', 'Bitte versuche es erneut.'));
                return false;
            }
        }
        if (hint !== sessionHint()) return false;
        this.logoutOfAccount();
        this.messageService.add({ severity: 'success', summary: 'In diesem Browser abgemeldet' });
        return true;
    }

    registerAccount = (data: RegisterCredentials): Observable<RegistrationResponse> =>
        this.http.post<RegistrationResponse>(ROUTE_REGISTER, data);

    confirmRegistration = (data: RegistrationConfirmation): Observable<void> =>
        this.http.post<void>(ROUTE_REGISTER + '/confirm', data);

    logoutOfAccount = () => {
        if (isUserLoggedIn()) {
            if (isPlatformBrowser(this.platformId)) {
                this.currentAccount.account.set(null);
                clearAccountData();
                this.sfw.reset();
                this.settings.reloadContent();
            }
            this.isSearchBarVisible.next(false);
            this.visibleUserName.next('');
        }
    };

    public resetPassword = (
        resetPasswordCredentials: ResetPasswordCredentials,
    ): Observable<string> | null => {
        if (!isUserLoggedIn()) {
            return null;
        }

        return this.http.post<string>(ROUTE_RESET_PASSWORD, resetPasswordCredentials);
    };

    public showLoginMessage = () => {
        this.messageService.add(ERR_OBJECT_INVALID_AUTHENTICATION);

        // navigate to login page
        void this.router.navigateByUrl(ROUTES_LIST[10].fullUrl);
    };

    public showNoAccessMessage = () => {
        this.messageService.add(
            getMessageObject(
                'error',
                'Kein Zugriff',
                'Bitte melde dich an, um Zugriff zu erhalten.',
            ),
        );
    };

    public deleteUserAccount = (
        userData: DeleteUserRequest,
    ): Observable<string> | null => {
        if (!isUserLoggedIn()) {
            return null;
        }

        return this.http.delete<string>(ROUTE_DELETE_USER_ACCOUNT, { body: userData });
    };

    /**
     * Function for getting the username if the user is logged in
     * @returns string | null
     */
    public getUserName = (): string | null => {
        if (!isUserLoggedIn()) {
            return null;
        }

        let userName: string = '';

        if (isPlatformBrowser(this.platformId)) {
            userName = localStorage.getItem('username') ?? '';

            if (!userName.trim()) {
                return null;
            }

            return userName;
        }

        return null;
    };

    /**
     * Function for getting the user statistic data of the watch time.
     * @returns Observable<WatchTimeStatistic> | null
     */
    public getUserStatisticWatchTime =
        (): Observable<WatchTimeStatistic> | null => {
            if (!isUserLoggedIn()) {
                return null;
            }

            return this.http
                .get<WatchTimeStatistic>(
                    ROUTE_STATISTIC_GET_WATCHTIME_PER_DAY,
                )
                .pipe(
                    shareReplay(1),
                    catchError((error: HttpErrorResponse) => {
                        return throwError(() => error);
                    }),
                );
        };

    public getUserRatings = (): Observable<RatingStatistic> | null => {
        if (!isUserLoggedIn()) {
            return null;
        }

        return this.http
            .get<RatingStatistic>(ROUTE_STATISTICS_GET_USER_RATINGS)
            .pipe(
                shareReplay(1),
                catchError((error: HttpErrorResponse) => {
                    return throwError(() => this.handleError(error));
                }),
            );
    };

    private handleError(error: HttpErrorResponse): Error {
        // Custom Error Handling
        return new Error(`API request failed: ${error.message}`);
    }
}
