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

import { computed, Inject, Injectable, signal } from '@angular/core';
import { accountStorageKey, APPEARANCE_KEY, CONTENT_SETTINGS_PREFIX } from '../constants/device-preferences';

import {
    allowAllBackgrounds, BACKGROUND_ACCESS, BACKGROUNDS, BackgroundAccess, BackgroundId,
    DEFAULT_BACKGROUND, DEFAULT_CUSTOM_COLOR, GRADIENT_DIRECTIONS, isBackground, isHexColor,
} from './backgrounds';

export const IMAGE_MODES = [
    { value: 'off', label: 'Anzeigen' },
    { value: 'cover', label: 'Verdecken' },
    { value: 'blur', label: 'Weichzeichnen' },
    { value: 'dim', label: 'Abdunkeln' },
] as const;
type ImageMode = typeof IMAGE_MODES[number]['value'];

function percent(value: number, fallback = 50): number {
    return Number.isInteger(value) && value >= 0 && value <= 100 ? value : fallback;
}

interface ContentSettings {
    imageMode: ImageMode;
    imageStrength: number;
    includeAdult: boolean;
    hideSpoilers: boolean;
    hideAdultTags: boolean;
}

function readContent(key: string | null): ContentSettings {
    const defaults: ContentSettings = { imageMode: 'off', imageStrength: 75, includeAdult: false, hideSpoilers: true, hideAdultTags: true };
    if (!key) return defaults;
    try {
        const saved = JSON.parse(localStorage.getItem(key) ?? '{}');
        return {
            imageMode: IMAGE_MODES.find(option => option.value === saved?.imageMode)?.value ?? defaults.imageMode,
            imageStrength: percent(saved?.imageStrength, defaults.imageStrength),
            includeAdult: saved?.includeAdult === true,
            hideSpoilers: saved?.hideSpoilers !== false,
            hideAdultTags: saved?.hideAdultTags !== false,
        };
    } catch {
        return defaults;
    }
}

export interface Appearance {
    background: BackgroundId;
    customColor: string;
    extraColors: readonly string[];
    direction: typeof GRADIENT_DIRECTIONS[number]['value'];
    lightBrightness: number;
    darkBrightness: number;
    transparency: number;
    theme: 'system' | 'light' | 'dark';
}

// Old "clear" values now occupy the upper half of the same slider.
function readTransparency(value: number, legacyGlass?: string): number {
    if (legacyGlass === 'reduced') return 0;
    if (legacyGlass === 'tinted') return 50;
    if (!Number.isInteger(value) || value < 0 || value > 100) return 85;
    return legacyGlass === 'clear' ? 50 + Math.round(value / 2) : value;
}

function readAppearance(): Appearance {
    try {
        const value = JSON.parse(localStorage.getItem(APPEARANCE_KEY) ?? '{}');
        return {
            background: isBackground(value?.background) ? value.background : DEFAULT_BACKGROUND.id,
            customColor: isHexColor(value?.customColor) ? value.customColor : DEFAULT_CUSTOM_COLOR,
            direction: GRADIENT_DIRECTIONS.find(item => item.value === value?.direction)?.value ?? 'to bottom',
            extraColors: Array.isArray(value?.extraColors) ? value.extraColors.filter(isHexColor).slice(0, 4) : [],
            lightBrightness: percent(value?.lightBrightness),
            darkBrightness: percent(value?.darkBrightness),
            transparency: readTransparency(value?.transparency, value?.glass),
            theme: value?.theme === 'dark' || value?.theme === 'light' ? value.theme : 'system',
        };
    } catch {
        return { theme: 'system', transparency: 85, background: DEFAULT_BACKGROUND.id, customColor: DEFAULT_CUSTOM_COLOR,
            extraColors: [], direction: 'to bottom', lightBrightness: 50, darkBrightness: 50 };
    }
}

@Injectable({ providedIn: 'root' })
export class SettingsService {
    constructor(@Inject(BACKGROUND_ACCESS) private readonly canUseBackground: BackgroundAccess = allowAllBackgrounds) {}

    private readonly deviceAppearance = signal(readAppearance());
    readonly appearance = this.deviceAppearance.asReadonly();
    readonly backgrounds = computed(() =>
        BACKGROUNDS.filter(option => option === DEFAULT_BACKGROUND || this.canUseBackground(option.id)));
    readonly activeBackground = computed(() =>
        this.backgrounds().find(option => option.id === this.appearance().background) ?? DEFAULT_BACKGROUND);
    readonly backgroundColor = computed(() => {
        const option = this.activeBackground();
        return option.id === 'custom' ? this.appearance().customColor : option.color;
    });
    readonly customStops = computed(() => {
        const { customColor, extraColors } = this.appearance();
        if (!extraColors.length) return null;
        const stops = [customColor, ...extraColors].map(color =>
            `color-mix(in srgb, ${color} var(--background-strength), var(--background-mix))`);
        return stops.join(', ');
    });
    readonly storageError = signal(false);

    private contentKey = accountStorageKey(CONTENT_SETTINGS_PREFIX);
    private readonly content = signal(readContent(this.contentKey));
    readonly includeAdult = computed(() => this.content().includeAdult);
    readonly hideSpoilers = computed(() => this.content().hideSpoilers);
    readonly hideAdultTags = computed(() => this.content().hideAdultTags);
    readonly imageMode = computed(() => this.content().imageMode);
    readonly imageStrength = computed(() => this.content().imageStrength);
    readonly imageFilter = computed(() => {
        const strength = this.imageStrength();
        switch (this.imageMode()) {
            case 'blur': return `blur(${strength < 50 ? strength * .36 : 4 + strength * .28}px)`;
            case 'dim': return `brightness(${70 - strength * .7}%)`;
            case 'cover': return 'opacity(0)';
            default: return '';
        }
    });
    readonly contentStorageError = signal(false);

    reloadContent(): void {
        this.contentKey = accountStorageKey(CONTENT_SETTINGS_PREFIX);
        this.content.set(readContent(this.contentKey));
        this.contentStorageError.set(false);
    }

    updateContent(change: Partial<ContentSettings>): void {
        const key = accountStorageKey(CONTENT_SETTINGS_PREFIX);
        if (key !== this.contentKey) this.reloadContent();
        const next = { ...this.content(), ...change };
        this.content.set(next);
        try {
            if (key) localStorage.setItem(key, JSON.stringify(next));
            this.contentStorageError.set(!key);
        } catch {
            this.contentStorageError.set(true);
        }
    }

    updateAppearance(change: Partial<Appearance>): void {
        if (change.background !== undefined && !this.backgrounds().some(option => option.id === change.background)) return;
        if (change.customColor !== undefined && (!isHexColor(change.customColor) || !this.canUseBackground('custom'))) return;
        if (change.direction !== undefined && !GRADIENT_DIRECTIONS.some(item => item.value === change.direction)) return;
        if (change.extraColors && (!this.canUseBackground('custom') || change.extraColors.length > 4 ||
            !change.extraColors.every(isHexColor))) return;
        const next = { ...this.appearance(), ...change };
        this.deviceAppearance.set(next);
        try {
            localStorage.setItem(APPEARANCE_KEY, JSON.stringify(next));
            this.storageError.set(false);
        } catch {
            this.storageError.set(true);
        }
    }
}
