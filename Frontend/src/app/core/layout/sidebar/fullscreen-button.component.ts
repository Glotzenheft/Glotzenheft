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

import { DOCUMENT } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { MessageService } from '@openng/optimus-ui/api';

interface WebKitFullscreenDocument extends Document {
    readonly webkitFullscreenEnabled?: boolean;
    readonly webkitFullscreenElement?: Element | null;
    webkitExitFullscreen?(): void;
}

@Component({
    selector: 'button[appFullscreen]',
    template: '<i aria-hidden="true" [class]="active() ? \'pi pi-window-minimize\' : \'pi pi-expand\'"></i>',
    host: {
        type: 'button',
        '[hidden]': '!supported',
        '[attr.aria-label]': 'label()',
        '[title]': 'label()',
        '(click)': 'toggle()',
        '(document:fullscreenchange)': 'sync()',
        '(document:webkitfullscreenchange)': 'sync()',
    },
})
export class FullscreenButtonComponent {
    private readonly document: WebKitFullscreenDocument = inject(DOCUMENT);
    private readonly root: HTMLElement & { webkitRequestFullscreen?(): void } = this.document.documentElement;
    private readonly messages = inject(MessageService);
    protected readonly supported = this.document.fullscreenEnabled ?? this.document.webkitFullscreenEnabled ?? false;
    protected readonly active = signal(this.isFullscreen());
    protected readonly label = computed(() => this.active() ? 'Vollbild beenden' : 'Vollbild öffnen');

    protected sync(): void { this.active.set(this.isFullscreen()); }

    protected async toggle(): Promise<void> {
        try {
            if (this.isFullscreen()) {
                if (this.document.exitFullscreen) await this.document.exitFullscreen();
                else this.document.webkitExitFullscreen?.();
            } else if (this.root.requestFullscreen) {
                await this.root.requestFullscreen();
            } else {
                this.root.webkitRequestFullscreen?.();
            }
        } catch {
            this.messages.add({ severity: 'warn', summary: 'Der Browser konnte den Vollbildmodus nicht wechseln.' });
        }
    }

    private isFullscreen(): boolean {
        return !!(this.document.fullscreenElement || this.document.webkitFullscreenElement);
    }
}
