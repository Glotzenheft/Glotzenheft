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

import { Component, computed, Directive, inject, input, linkedSignal } from '@angular/core';
import { SfwService } from '../core/settings/sfw.service';
import { SettingsService } from '../core/settings/settings.service';

// Each occurrence has its own reveal state, including reused search and tracklist rows.
@Directive({ selector: '[appImageGuard]', exportAs: 'imageGuard' })
export class ImageGuardDirective {
    readonly appImageGuard = input.required<number | string | null>();
    private readonly settings = inject(SettingsService);
    private readonly sfw = inject(SfwService);
    readonly suppressed = computed(() => this.appImageGuard() !== null && this.sfw.restricted());
    readonly revealed = linkedSignal({
        source: () => [this.suppressed(), this.appImageGuard(), this.settings.imageMode(), this.settings.imageStrength()],
        computation: () => false,
    });
    readonly hidden = computed(() => this.suppressed() ||
        (this.appImageGuard() !== null && this.settings.imageMode() !== 'off' && !this.revealed()));
    readonly covered = computed(() => this.suppressed() || (this.hidden() && this.settings.imageMode() === 'cover'));
    readonly filter = computed(() => this.hidden() ? this.settings.imageFilter() : '');
}

// The original image viewer is only mounted after reveal, so its preview cannot bypass the cover.
@Component({
    selector: 'app-image-cover',
    template: `
        @if (src() && !guard().covered()) {
            <img [src]="src()" [style.filter]="guard().filter()" loading="lazy" alt="">
        }
        @if (!guard().suppressed()) {
            <button type="button" class="action-tile" (click)="guard().revealed.set(true)"
                    [attr.aria-label]="label()" [title]="label()">
                <i class="pi pi-eye-slash" aria-hidden="true"></i><span>18+ anzeigen</span>
            </button>
        }
    `,
    styles: `
        :host {
            display: grid;
            place-items: center;
            position: relative;
            isolation: isolate;
            width: 100%;
            aspect-ratio: 2 / 3;
            overflow: hidden;
            border-radius: inherit;
            background: var(--material-base);
            container-type: inline-size;
        }
        img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
        button.action-tile {
            position: relative;
            z-index: 1;
            padding: .5rem;
            min-height: 2.5rem;
            min-width: 2.5rem;
            justify-content: center;
            background: var(--glass-sheen), var(--material-base);
            color: var(--glass-ink);
            cursor: pointer;
            font: inherit;
            font-size: .85rem;
            gap: .4rem;
        }
        button:hover { border-color: currentColor; }
        button:focus-visible { outline-offset: -3px; }
        @container (width <= 9rem) { span { display: none; } }
    `,
})
export class ImageCoverComponent {
    readonly guard = input.required<ImageGuardDirective>();
    readonly src = input<string | null>(null);
    readonly label = input('18+-Bild anzeigen');
}
