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

import { afterRenderEffect, Component, ElementRef, input, linkedSignal, output, viewChild } from '@angular/core';

@Component({
    selector: 'app-admin-search',
    host: { '[class.open]': 'open()' },
    template: `
        @if (open()) {
            <div class="action-tile search-field" role="search">
                <i class="pi pi-search" aria-hidden="true"></i>
                <input #field type="search" maxlength="180" [value]="value()" [attr.aria-label]="label()"
                    [placeholder]="label()" (input)="changed.emit(field.value)"
                    (keydown.escape)="$event.preventDefault(); $event.stopPropagation(); close()" />
            </div>
            @if (!expanded()) {
                <button type="button" class="action-tile square" aria-label="Suche schließen und leeren"
                    (click)="close()"><i class="pi pi-times"></i></button>
            }
        } @else {
            <button #opener type="button" class="action-tile square" aria-label="Suchen"
                (click)="open.set(true)"><i class="pi pi-search"></i></button>
        }
    `,
    styles: `
        :host {display:flex;gap:.5rem;min-width:0}
        :host.open {width:min(100%,19rem)}
        .search-field {min-width:0;flex:1;padding:0 .85rem;gap:.6rem;min-height:2.75rem}
        .search-field:focus-within {outline:2px solid currentColor;outline-offset:2px}
        .search-field input[type=search] {flex:1;min-width:0;background:transparent;border:0;
            color:inherit;font:inherit;outline:none;height:2.5rem;padding:0}
        input::placeholder {color:inherit;opacity:.8}
        .square {flex:none;width:2.75rem}
    `,
})
export class AdminSearchComponent {
    readonly label = input('Funktion suchen');
    readonly value = input('');
    readonly expanded = input(false);
    readonly changed = output<string>();
    readonly open = linkedSignal<string, boolean>({
        source: this.value,
        computation: (term, previous) => this.expanded() || !!term || !!previous?.value,
    });
    private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
    private readonly opener = viewChild<ElementRef<HTMLButtonElement>>('opener');
    private restoreFocus = false;

    constructor() {
        afterRenderEffect(() => {
            if (this.restoreFocus) {
                this.opener()?.nativeElement.focus({preventScroll:true});
                this.restoreFocus = false;
            } else if (!this.expanded()) {
                this.field()?.nativeElement.focus({preventScroll:true});
            }
        });
    }

    close() {
        this.changed.emit('');
        if (this.expanded()) {
            this.field()?.nativeElement.focus();
        } else {
            this.restoreFocus = true;
            this.open.set(false);
        }
    }
}
