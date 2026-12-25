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

import {
    afterNextRender, Component, computed, Directive, effect, inject, Injector, input, output,
    TemplateRef, untracked, ViewContainerRef,
} from '@angular/core';
import { SfwService } from '../core/settings/sfw.service';
import { SettingsService } from '../core/settings/settings.service';

@Component({
    selector: 'app-spoiler-placeholder',
    template: `
        <button type="button" class="action-tile" (click)="reveal.emit()">
            <i class="pi pi-eye-slash" aria-hidden="true"></i> {{ label() }}
        </button>
    `,
    styles: `
        :host { display: inline-flex; flex: none; max-width: 100%; }
        button {
            width: 100%;
            min-height: 2rem;
            justify-content: center;
            gap: .4rem;
            padding: .35rem .65rem;
            font: inherit;
            font-size: .875rem;
            color: var(--glass-ink);
            cursor: pointer;
        }
        button:hover { background-color: var(--glass-hover); }
    `,
})
class SpoilerPlaceholderComponent {
    readonly label = input.required<string>();
    readonly reveal = output<void>();
}

// Only instantiate the protected markup after disclosure. Titles, links and accessible names
// must stay out of the DOM while the tag is hidden.
@Directive({ selector: '[appSpoiler]' })
export class SpoilerDirective {
    readonly appSpoiler = input.required<{ id: number; isSpoiler?: boolean; isAdult?: boolean }>();
    private readonly sfw = inject(SfwService);
    private readonly settings = inject(SettingsService);
    private readonly container = inject(ViewContainerRef);
    private readonly template = inject(TemplateRef);
    private readonly injector = inject(Injector);
    private readonly protection = computed(() => {
        const tag = this.appSpoiler();
        const spoiler = tag.isSpoiler && this.settings.hideSpoilers();
        const adult = tag.isAdult && this.settings.hideAdultTags();
        if (!spoiler && !adult) return null;
        const label = spoiler && adult ? '18+-Spoiler anzeigen' : adult ? '18+-Tag anzeigen' : 'Spoiler anzeigen';
        return { id: tag.id, label };
    }, { equal: (a, b) => a?.id === b?.id && a?.label === b?.label });

    constructor() {
        effect(() => {
            const suppress = this.sfw.restricted() && this.appSpoiler().isAdult;
            const hidden = this.protection();
            untracked(() => {
                this.container.clear();
                if (suppress) return;
                if (hidden) {
                    const placeholder = this.container.createComponent(SpoilerPlaceholderComponent);
                    placeholder.setInput('label', hidden.label);
                    placeholder.instance.reveal.subscribe(() => this.reveal());
                } else {
                    this.container.createEmbeddedView(this.template);
                }
            });
        });
    }

    private reveal(): void {
        this.container.clear();
        const view = this.container.createEmbeddedView(this.template);
        afterNextRender(() => {
            const target = view.rootNodes.find(node => node instanceof HTMLElement);
            target?.focus({ preventScroll: true });
        }, { injector: this.injector });
    }
}
