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

import { DestroyRef, DOCUMENT, effect, inject, Injectable } from '@angular/core';
import { SettingsService } from './settings.service';

@Injectable({ providedIn: 'root' })
export class ThemeService {
    constructor() {
        const document = inject(DOCUMENT);
        const settings = inject(SettingsService);
        const system = document.defaultView?.matchMedia?.('(prefers-color-scheme: dark)');
        if (!system) return;

        const apply = () => {
            const { theme, transparency, direction } = settings.appearance();
            const color = settings.backgroundColor();
            document.documentElement.classList.toggle('colored-background', !!color);
            document.documentElement.style.setProperty('--background-seed', color);
            const style = document.documentElement.style;
            document.documentElement.classList.toggle('radial-background', direction === 'radial');
            style.setProperty('--gradient-direction', direction === 'radial' ? null : direction);
            style.setProperty('--custom-stops', settings.activeBackground().id === 'custom' ? settings.customStops() : null);
            style.setProperty('--light-brightness', String(settings.appearance().lightBrightness));
            style.setProperty('--dark-brightness', String(settings.appearance().darkBrightness));
            document.documentElement.classList.toggle('app-dark',
                theme === 'dark' || (theme === 'system' && system.matches));
            document.documentElement.classList.toggle('glass-reduced', transparency === 0);
            document.documentElement.style.setProperty('--transparency', String(transparency));
        };
        apply();
        effect(apply);
        system.addEventListener('change', apply);
        inject(DestroyRef).onDestroy(() => system.removeEventListener('change', apply));
    }
}
