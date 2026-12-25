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

import { Component, inject, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from '@openng/optimus-ui/button';
import { Select } from '@openng/optimus-ui/select';
import { GRADIENT_DIRECTIONS } from '../../core/settings/backgrounds';
import { SliderModule } from '@openng/optimus-ui/slider';
import { SettingsService } from '../../core/settings/settings.service';

@Component({
    selector: 'app-appearance-controls',
    imports: [FormsModule, SliderModule, Button, Select],
    templateUrl: './appearance-controls.component.html',
    styleUrl: './appearance-controls.component.css',
})
export class AppearanceControlsComponent {
    readonly compact = input(false);
    readonly settings = inject(SettingsService);
    readonly directions = [...GRADIENT_DIRECTIONS];
    readonly stopDefaults = ['#8351d4', '#e87940', '#26948d', '#237de7'];
    readonly brightnessControls = [
        { key: 'lightBrightness', label: 'Helligkeit im hellen Modus' },
        { key: 'darkBrightness', label: 'Helligkeit im dunklen Modus' },
    ] as const;

    setBrightness(key: 'lightBrightness' | 'darkBrightness', value: number): void {
        this.settings.updateAppearance({ [key]: value });
    }

    updateStop(index: number, color?: string): void {
        const extraColors = [...this.settings.appearance().extraColors];
        if (color) extraColors[index] = color;
        else extraColors.splice(index, 1);
        this.settings.updateAppearance({ background: 'custom', extraColors });
    }

    readonly themes = { system: 'System', light: 'Hell', dark: 'Dunkel' } as const;
    readonly themeKeys = Object.keys(this.themes) as (keyof typeof this.themes)[];
}
