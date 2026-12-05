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

import { ChangeDetectionStrategy, Component, EventEmitter, OnInit, Output } from '@angular/core';
import { Router } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { IconFieldModule } from '@openng/optimus-ui/iconfield';
import { InputIcon } from '@openng/optimus-ui/inputicon';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { TooltipModule } from '@openng/optimus-ui/tooltip';
import { isUserLoggedIn } from '../../../../guards/auth.guard';
import { ROUTES_LIST } from '../../../../app/shared/variables/routes-list';
import { UC_UpdateSearchTerm } from '../../../../app/core/use-cases/search/update-search-term.use-case';
import { UC_IsSearchBarVisible } from '../../../../app/core/use-cases/user/get-is-search-bar-visible.use-case';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-search-bar',
    imports: [
        InputTextModule,
        InputIcon,
        IconFieldModule,
        ButtonModule,
        TooltipModule,
    ],
    templateUrl: './search-bar.component.html',
    styleUrl: './search-bar.component.css',
    providers: [UC_UpdateSearchTerm, UC_IsSearchBarVisible],
})
export class SearchBarComponent implements OnInit {
    searchQuery: string = '';
    public isVisible: boolean = isUserLoggedIn();

    @Output() emitSearchQuery: EventEmitter<string> =
        new EventEmitter<string>();

    constructor(
        private router: Router,
        private updateSearchTermUseCase: UC_UpdateSearchTerm,
        private isSearchBarVisibleUseCase: UC_IsSearchBarVisible,
    ) {}

    ngOnInit(): void {
        this.isSearchBarVisibleUseCase
            .observe()
            .subscribe((status: boolean) => {
                this.isVisible = status;
            });
    }

    navigateToSearch = () => {
        this.emitSearchQuery.emit(this.searchQuery);
        this.updateSearchTermUseCase.execute(this.searchQuery);

        if (this.router.url !== `/${ROUTES_LIST[4].fullUrl}`) {
            // checking if user is already on multi search route
            void this.router.navigateByUrl(ROUTES_LIST[4].fullUrl);
        }
    };

    handleInput = (event: Event) => {
        this.searchQuery = (event.target as HTMLInputElement).value;
    };

    public navigateToMultiSearch = () => {
        void this.router.navigateByUrl(ROUTES_LIST[4].fullUrl);
    };
}
