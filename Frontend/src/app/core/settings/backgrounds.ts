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

import { InjectionToken } from '@angular/core';

export const BACKGROUNDS = [
    { id: 'petrol', label: 'Petrol', color: null },
    { id: 'ocean', label: 'Ozean', color: '#237de7' },
    { id: 'forest', label: 'Wald', color: '#24874b' },
    { id: 'lavender', label: 'Lavendel', color: '#9853dc' },
    { id: 'berry', label: 'Beere', color: '#df3776' },
    { id: 'amber', label: 'Bernstein', color: '#e98b14' },
    { id: 'custom', label: 'Eigene Farbe', color: null },
] as const;

export const GRADIENT_DIRECTIONS = [
    { value: 'to bottom', label: '↓ Von oben' },
    { value: 'to bottom left', label: '↙ Von oben rechts' },
    { value: 'to left', label: '← Von rechts' },
    { value: 'to top left', label: '↖ Von unten rechts' },
    { value: 'to top', label: '↑ Von unten' },
    { value: 'to top right', label: '↗ Von unten links' },
    { value: 'to right', label: '→ Von links' },
    { value: 'to bottom right', label: '↘ Von oben links' },
    { value: 'radial', label: '◎ Von der Mitte nach außen' },
] as const;

export type BackgroundId = typeof BACKGROUNDS[number]['id'];
export const DEFAULT_BACKGROUND = BACKGROUNDS[0];
export const DEFAULT_CUSTOM_COLOR = '#26948d';

export function isBackground(id: unknown): id is BackgroundId {
    return BACKGROUNDS.some(option => option.id === id);
}

export function isHexColor(value: unknown): value is string {
    return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
}

// A future account provider can read a signal with server-supplied entitlements here.
export type BackgroundAccess = (id: BackgroundId) => boolean;
export const allowAllBackgrounds: BackgroundAccess = () => true;
export const BACKGROUND_ACCESS = new InjectionToken<BackgroundAccess>('Background access', {
    providedIn: 'root',
    factory: () => allowAllBackgrounds,
});
