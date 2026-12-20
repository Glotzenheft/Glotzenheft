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
import { afterNextRender, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MultiSelect } from '@openng/optimus-ui/multiselect';
import { TRACKLIST_TAG_TYPE_OPTIONS } from '../../models/constants/tracklist-tag-type.constants';
import { TracklistTagType } from '../../models/tracklist-tag-type.enum';
import { AssignmentChangesComponent } from '../../../../tracklists/components/assignment-changes/assignment-changes.component';
import { Tooltip } from '@openng/optimus-ui/tooltip';
import {
    DynamicDialogConfig,
} from '@openng/optimus-ui/dynamicdialog';
import { Skeleton } from '@openng/optimus-ui/skeleton';
import { PickList } from '@openng/optimus-ui/picklist';
import { TracklistTagTypeLabelPipe } from '../../../../../../shared/pipes/tracklist-tags/tracklist-tag-type-label.pipe';
import { TracklistTagLightResponseDto as Tag } from '../../models/response/tracklist-tag-light-response.dto';
import { TracklistTagService } from '../../services/tracklist-tag.service';

import { AssignmentSave } from '../../services/assignment-save';

@Component({
    selector: 'app-tracklist-tag-assignment-dialog',
    imports: [
        AssignmentChangesComponent,
        Tooltip,
        FormsModule,
        MultiSelect,
        PickList,
        Skeleton,
        TracklistTagTypeLabelPipe,
    ],
    templateUrl: './tracklist-tag-assignment-dialog.component.html',
    styleUrl: './tracklist-tag-assignment-dialog.component.css',
})
export class TracklistTagAssignmentDialogComponent {
    readonly assignment = new AssignmentSave();
    private readonly picker = viewChild(PickList);
    private readonly existing: Tag[] = inject(DynamicDialogConfig).data.tags;
    private readonly original = new Set(this.existing.map((tag) => tag.id));
    readonly state = signal<'loading' | 'ready' | 'error'>('loading');
    readonly pasting = signal(false);
    readonly notice = signal('');
    readonly source = signal<Tag[]>([]);
    readonly target = signal<Tag[]>([]);
    private readonly linked = new Map(
        this.existing.map((tag) => [tag.id, tag]),
    );
    readonly added = signal<Tag[]>([]);
    readonly removed = signal<Tag[]>([]);
    private readonly collator = new Intl.Collator('de', {
        sensitivity: 'base',
        numeric: true,
    });
    private tags: Tag[] = [...this.existing];
    readonly categories = [...TRACKLIST_TAG_TYPE_OPTIONS].sort((a, b) =>
        a.label.localeCompare(b.label, 'de'),
    );
    selectedCategories: TracklistTagType[] = [];
    descending = false;

    constructor() {
        const host = inject<ElementRef<HTMLElement>>(ElementRef);
        afterNextRender(() => host.nativeElement.querySelector<HTMLInputElement>('p-picklist input')?.focus());
        this.refreshLists();
        inject(TracklistTagService)
            .getAllTags()
            .pipe(takeUntilDestroyed())
            .subscribe({
                next: (tags) => {
                    const byId = new Map(this.existing.map(tag => [tag.id, tag]));
                    for (const tag of tags) byId.set(tag.id, tag);
                    this.tags = [...byId.values()];
                    this.tags.sort((a, b) =>
                        this.collator.compare(a.tagName, b.tagName),
                    );
                    if (this.descending) this.tags.reverse();
                    this.refreshLists();
                    // PickList caches filtered rows separately for bulk actions.
                    const picker = this.picker();
                    if (picker && this.queries.source) picker.filter(this.source(), picker.SOURCE_LIST);
                    if (picker && this.queries.target) picker.filter(this.target(), picker.TARGET_LIST);
                    this.state.set('ready');
                },
                error: () => this.state.set('error'),
            });
    }

    filterCategories(categories: TracklistTagType[] | null): void {
        this.selectedCategories = categories ?? [];
        const picker = this.picker();
        if (picker) {
            picker.selectedItemsSource = [];
            picker.selectedItemsTarget = [];
        }
        this.refreshLists();
    }

    toggleSort(): void {
        this.descending = !this.descending;
        this.tags.reverse();
        this.refreshLists();
    }

    move(tags: Tag[], link: boolean): void {
        for (const tag of tags) {
            if (link) this.linked.set(tag.id, tag);
            else this.linked.delete(tag.id);
        }
        this.added.set(
            [...this.linked.values()].filter(
                (tag) => !this.original.has(tag.id),
            ),
        );
        this.removed.set(
            this.existing.filter((tag) => !this.linked.has(tag.id)),
        );
        this.refreshLists();
    }

    private readonly queries = { source: '', target: '' };

    prioritize(side: 'source' | 'target', query = ''): void {
        if (this.queries[side] === query) return;
        this.queries[side] = query;
        this.refreshLists();
    }

    private ranked(tags: Tag[], query: string): Tag[] {
        if (!query) return tags;
        const rank = (tag: Tag) => {
            const name = tag.tagName.toLocaleLowerCase();
            if (name === query) return 0;
            if (name.startsWith(query)) return 1;
            return name.includes(query) ? 2 : 3;
        };
        return tags.sort((a, b) => rank(a) - rank(b));
    }

    private refreshLists(): void {
        const categories = new Set(this.selectedCategories);
        const source: Tag[] = [];
        const target: Tag[] = [];
        for (const tag of this.tags) {
            if (categories.size && !categories.has(tag.tracklistTagType))
                continue;
            (this.linked.has(tag.id) ? target : source).push(tag);
        }
        this.source.set(this.ranked(source, this.queries.source));
        this.target.set(this.ranked(target, this.queries.target));
    }

    async pasteIds(): Promise<void> {
        this.pasting.set(true);
        try {
            const text = await navigator.clipboard.readText();
            const ids = new Set(text.match(/\d+/g)?.map(Number));
            if (!ids.size) {
                this.notice.set(
                    'Keine Tag-IDs in der Zwischenablage gefunden.',
                );
                return;
            }
            const added = this.tags.filter(
                (tag) => ids.has(tag.id) && !this.linked.has(tag.id),
            );
            if (!added.length) {
                this.notice.set('Keine neuen passenden Tags gefunden.');
                return;
            }
            const picker = this.picker();
            if (picker)
                picker.selectedItemsSource = picker.selectedItemsSource.filter(
                    (tag) => !ids.has(tag.id),
                );
            this.move(added, true);
            this.notice.set(
                added.length === 1
                    ? 'Ein Tag eingefügt.'
                    : `${added.length} Tags eingefügt.`,
            );
        } catch {
            this.notice.set('Die Zwischenablage konnte nicht gelesen werden.');
        } finally {
            this.pasting.set(false);
        }
    }

    save(): void {
        const added = this.added().map((tag) => tag.id);
        const removed = this.removed().map((tag) => tag.id);
        this.assignment.submit({ added, removed }, 'Tags');
    }
}
