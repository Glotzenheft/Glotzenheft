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

import { Component, input } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { InputText } from '@openng/optimus-ui/inputtext';
import { Button } from '@openng/optimus-ui/button';
import { Tooltip } from '@openng/optimus-ui/tooltip';

@Component({
    selector: 'app-tag-color',
    imports: [ReactiveFormsModule, InputText, Button, Tooltip],
    templateUrl: './tag-color.component.html',
    styleUrl: './tag-color.component.css',
})
export class TagColorComponent {
    readonly control = input.required<FormControl<string | null>>();

    get preview(): string | null {
        const value = this.control().value;
        return value && /^#?[a-fA-F0-9]{6}$/.test(value) ? '#' + value.replace(/^#/, '') : null;
    }

    onColorChange(event: Event): void {
        const input = event.target as HTMLInputElement;
        this.control().setValue(input.value);
    }

    randomizeColor(): void {
        const hex = Math.floor(Math.random() * 0x1000000).toString(16).padStart(6, '0');
        this.control().setValue('#' + hex);
    }

    clearColor(): void {
        this.control().setValue(null);
    }
}
