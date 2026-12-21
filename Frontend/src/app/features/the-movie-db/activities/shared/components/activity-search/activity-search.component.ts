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

import { ChangeDetectionStrategy, ChangeDetectorRef, Component, inject, input, linkedSignal, output } from '@angular/core';
import { FormsModule } from '@angular/forms';

@Component({
    selector: 'app-activity-search',
    imports: [FormsModule],
    templateUrl: './activity-search.component.html',
    styleUrl: './activity-search.component.css',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { '[class.open]': 'searching()' },
})
export class ActivitySearchComponent {
    private readonly changes = inject(ChangeDetectorRef);
    readonly searchQuery = input.required<string>();
    readonly submitted = output<string>();
    readonly searchDraft = linkedSignal(this.searchQuery);
    readonly searching = linkedSignal<string, boolean>({
        source: this.searchQuery,
        computation: (search, previous) => !!search || !!previous?.value,
    });

    submitSearch(input: HTMLInputElement, event?: Event): void {
        if (event instanceof KeyboardEvent && event.isComposing) return;
        event?.preventDefault();
        const search = input.value.trim();
        input.blur();
        this.searchDraft.set(search);
        if (search !== this.searchQuery()) this.submitted.emit(search);
    }

    reset(): void {
        this.searchDraft.set('');
        this.searching.set(false);
    }

    toggleSearch(open: boolean, focusTarget: HTMLElement): void {
        if (open) {
            this.searching.set(true);
        } else {
            this.reset();
            if (this.searchQuery()) this.submitted.emit('');
        }
        this.changes.detectChanges();
        focusTarget.focus({ preventScroll: true });
    }
}
