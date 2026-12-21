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

import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

export interface ActiveFilter {
    value: string;
    label: string;
    excluded?: boolean;
}

@Component({
    selector: 'app-active-filters',
    templateUrl: './active-filters.component.html',
    styleUrl: './active-filters.component.css',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ActiveFiltersComponent {
    readonly filters = input.required<ActiveFilter[]>();
    readonly search = input('');
    readonly removed = output<string>();
    readonly reset = output<void>();
}
