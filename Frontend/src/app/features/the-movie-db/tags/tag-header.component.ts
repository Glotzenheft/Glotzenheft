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

import { Component, computed, input, output, signal } from '@angular/core';
import { DatePipe, SlicePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MenuItem } from '@openng/optimus-ui/api';
import { Menu } from '@openng/optimus-ui/menu';
import { SplitButton } from '@openng/optimus-ui/splitbutton';

@Component({
    selector: 'app-tag-header',
    imports: [DatePipe, SlicePipe, RouterLink, Menu, SplitButton],
    templateUrl: './tag-header.component.html',
    styleUrl: './tag-header.component.css',
})
export class TagHeaderComponent {
    readonly name = input.required<string>();
    readonly color = input<string | null>();
    readonly category = input<string>();
    readonly description = input<string | null>();
    readonly createdAt = input<string | null>();
    readonly updatedAt = input<string | null>();
    readonly overviewUrl = input.required<string>();
    readonly backLabel = input.required<string>();
    readonly menuLabel = input.required<string>();
    readonly primaryAllowed = input(true);
    readonly primaryLabel = input.required<string>();
    readonly primaryIcon = input.required<string>();
    readonly primary = output<void>();
    readonly actions = input.required<MenuItem[]>();
    readonly busy = input(false);
    readonly expanded = signal(false);
    readonly mobileActions = computed(() => [
        ...(this.primaryAllowed() ? [{ label: this.primaryLabel(), icon: this.primaryIcon(), command: () => this.primary.emit() }] : []),
        ...this.actions(),
    ]);
}
