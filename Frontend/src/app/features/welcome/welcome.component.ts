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

import { ChangeDetectionStrategy, Component } from '@angular/core';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { IconFieldModule } from '@openng/optimus-ui/iconfield';
import { InputIconModule } from '@openng/optimus-ui/inputicon';
import { TooltipModule } from '@openng/optimus-ui/tooltip';
import { ButtonModule } from '@openng/optimus-ui/button';
import { isUserLoggedIn } from '../../core/auth/stored-token';
import { UC_NavigateToSpecificPage } from '../../core/use-cases/navigation/navigate-to-specific-page.use-case';
import { CommonModule } from '@angular/common';
import {
    AUTHENTICATION_URLS,
    TMDB_SIDEBAR_URLS,
} from "../../core/constants/urls.constants";

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-start-main',
    imports: [
        InputTextModule,
        IconFieldModule,
        InputIconModule,
        TooltipModule,
        ButtonModule,
        CommonModule,
    ],
    templateUrl: './welcome.component.html',
    styleUrl: './welcome.component.css',
    providers: [UC_NavigateToSpecificPage],
})
export class WelcomeComponent {
    public areLoginButtonsVisible: boolean = !isUserLoggedIn();
    public isLoading: boolean = false;

    constructor(
        private readonly navigateToSpecificPageUseCase: UC_NavigateToSpecificPage,
    ) {}

    public navigateToLogin = () => {
        this.navigateToSpecificPageUseCase.execute(AUTHENTICATION_URLS.logIn);
    };

    public navigateToDashboard = () => {
        this.navigateToSpecificPageUseCase.execute(TMDB_SIDEBAR_URLS.dashboard);
    };

    public navigateToRegister = () => {
        this.navigateToSpecificPageUseCase.execute(AUTHENTICATION_URLS.register);
    };
}
