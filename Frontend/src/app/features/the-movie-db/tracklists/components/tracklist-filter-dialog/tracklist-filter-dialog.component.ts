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

import { FeatureAccess } from '../../../../../core/auth/feature-access';
import { SfwService } from '../../../../../core/settings/sfw.service';
import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { Dialog } from '@openng/optimus-ui/dialog';
import { TRACKLIST_DIALOG_BREAKPOINTS, TRACKLIST_DIALOG_SIZE } from '../../tracklist/models/constants/tracklist-dialog.constants';
import { filterGroups, FilterSelection, scores } from '../tracklist-filters';

@Component({
    selector: 'app-tracklist-filter-dialog',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Dialog],
    // The custom header replaces the built-in close button and its Escape listener.
    host: { '(document:keydown.escape)': 'helpVisible() ? helpVisible.set(false) : cancel.emit()' },
    templateUrl: './tracklist-filter-dialog.component.html',
    styleUrl: './tracklist-filter-dialog.component.css',
})
export class TracklistFilterDialogComponent {
    readonly access = inject(FeatureAccess);
    readonly size = { ...TRACKLIST_DIALOG_SIZE, '--glass-fill': 'var(--glass-tint)' };
    readonly breakpoints = TRACKLIST_DIALOG_BREAKPOINTS;
    readonly helpVisible = signal(false);
    readonly selection = input.required<FilterSelection>();
    readonly apply = output<FilterSelection>();
    readonly cancel = output<void>();
    private readonly sfw = inject(SfwService);
    readonly groups = computed(() => filterGroups.map(group => ({
        ...group, options: group.options.filter(option =>
            (!this.sfw.restricted() || option.value !== 'adult') &&
            (this.access.allowed('tags.read') || !['tags','multipleTags'].includes(option.value))),
    })));
    readonly draft = linkedSignal(() => new Map(this.selection()));

    readonly included = computed(() => [...this.draft().values()].filter(mode => mode === 'include').length);
    readonly excluded = computed(() => this.draft().size - this.included());

    cycle(value: string): void {
        const next = new Map(this.draft());
        const current = next.get(value);
        if (current === 'exclude') {
            next.delete(value);
        } else {
            const mode = current ? 'exclude' : 'include';
            // Keep individual exclusions when narrowing "Bewertet" to specific scores.
            if (value === 'rated') {
                for (const score of scores) {
                    if (next.get(score) === 'include') next.delete(score);
                }
            } else if (scores.includes(value) && mode === 'include') {
                next.delete('rated');
            }
            next.set(value, mode);
        }
        this.draft.set(next);
    }

    reset(): void {
        this.draft.set(new Map());
    }
}
