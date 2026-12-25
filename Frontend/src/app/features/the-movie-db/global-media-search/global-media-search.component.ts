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

import { SfwService } from '../../../core/settings/sfw.service';
import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { MEDIA_SEARCH_URL } from '../../../core/constants/urls.constants';
import { KEY_LOCAL_STORAGE_LAST_AUTH_TOKEN } from '../../../shared/variables/local-storage-keys';
import { SearchHistoryService } from './search-history.service';

@Component({
    selector: 'app-global-media-search',
    changeDetection: ChangeDetectionStrategy.OnPush,
    providers: [SearchHistoryService],
    templateUrl: './global-media-search.component.html',
    styleUrl: './global-media-search.component.css',
    host: {
        '(document:pointerdown)': 'closeOutside($event)',
        '(document:focusin)': 'closeOutside($event)',
        '(keydown.escape)': 'escape($event)',
        '(window:storage)': 'storageChanged($event)',
    },
})
export class GlobalMediaSearchComponent {
    readonly dismissKeyboardOnSubmit = input(false);
    private readonly router = inject(Router);
    private readonly sfw = inject(SfwService);
    private readonly history = inject(SearchHistoryService);
    private readonly host = inject(ElementRef<HTMLElement>);
    private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('query');
    protected readonly entries = signal<string[]>([]);
    private readonly filter = signal('');
    protected readonly matches = computed(() => {
        if (this.sfw.restricted()) return [];
        const text = this.filter().trim().toLowerCase();
        return this.entries().filter(term => term.toLowerCase().includes(text));
    });

    constructor() {
        effect(() => {
            if (this.sfw.restricted()) {
                this.entries.set([]);
                this.field().nativeElement.value = '';
            }
        });
    }

    focus(): void {
        this.field().nativeElement.focus({ preventScroll: true });
    }

    protected showHistory(): void {
        if (this.sfw.restricted()) return;
        this.filter.set('');
        this.entries.set(this.history.read());
    }

    protected onInput(value: string): void {
        if (this.sfw.restricted()) return;
        if (!this.entries().length) this.entries.set(this.history.read());
        this.filter.set(value);
    }

    protected closeOutside(event: Event): void {
        if (this.entries().length && !this.host.nativeElement.contains(event.target as Node)) {
            this.entries.set([]);
        }
    }

    protected escape(event: Event): void {
        if (!this.matches().length) return;
        event.stopPropagation();
        this.focus();
        this.entries.set([]);
    }

    protected storageChanged(event: StorageEvent): void {
        if (event.key === null || event.key === KEY_LOCAL_STORAGE_LAST_AUTH_TOKEN) {
            this.entries.set([]);
            this.field().nativeElement.value = '';
        } else if (!this.sfw.restricted() && this.entries().length) {
            this.entries.set(this.history.read());
        }
    }

    protected remove(term?: string): void {
        if (this.sfw.restricted()) return;
        if (term === undefined) this.history.clear();
        else this.history.remove(term);
        const filter = this.filter();
        this.focus();
        this.filter.set(filter);
        this.entries.set(this.history.read());
    }

    protected submit(event: Event, query: string): void {
        event.preventDefault();
        const q = query.trim();
        if (!q) return;
        if (!this.sfw.restricted()) this.history.remember(q);
        this.field().nativeElement.value = query;
        if (this.dismissKeyboardOnSubmit()) this.field().nativeElement.blur();
        else this.focus();
        this.entries.set([]);
        void this.router.navigate(['/' + MEDIA_SEARCH_URL], { queryParams: { q } });
    }
}
