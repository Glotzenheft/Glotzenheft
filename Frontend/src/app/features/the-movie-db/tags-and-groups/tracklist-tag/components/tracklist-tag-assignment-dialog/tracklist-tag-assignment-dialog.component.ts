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
import { Component, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MultiSelect } from '@openng/optimus-ui/multiselect';
import { TRACKLIST_TAG_TYPE_OPTIONS } from '../../models/constants/tracklist-tag-type.constants';
import { TracklistTagType } from '../../models/tracklist-tag-type.enum';
import { AssignmentChangesComponent } from '../../../../tracklists/components/assignment-changes/assignment-changes.component';
import { Button } from '@openng/optimus-ui/button';
import {
    DynamicDialogConfig,
    DynamicDialogRef,
} from '@openng/optimus-ui/dynamicdialog';
import { PickList } from '@openng/optimus-ui/picklist';
import { TracklistTagTypeLabelPipe } from '../../../../../../shared/pipes/tracklist-tags/tracklist-tag-type-label.pipe';
import { TracklistTagLightResponseDto as Tag } from '../../models/response/tracklist-tag-light-response.dto';
import { TracklistTagService } from '../../services/tracklist-tag.service';

@Component({
    selector: 'app-tracklist-tag-assignment-dialog',
    imports: [
        AssignmentChangesComponent,
        Button,
        FormsModule,
        MultiSelect,
        PickList,
        TracklistTagTypeLabelPipe,
    ],
    templateUrl: './tracklist-tag-assignment-dialog.component.html',
    styleUrl: './tracklist-tag-assignment-dialog.component.css',
})
export class TracklistTagAssignmentDialogComponent {
    readonly ref = inject(DynamicDialogRef);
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
    private tags: Tag[] = [];
    readonly categories = [...TRACKLIST_TAG_TYPE_OPTIONS].sort((a, b) =>
        a.label.localeCompare(b.label, 'de'),
    );
    selectedCategories: TracklistTagType[] = [];
    descending = false;

    constructor() {
        inject(TracklistTagService)
            .getAllTags()
            .pipe(takeUntilDestroyed())
            .subscribe({
                next: (tags) => {
                    const byId = new Map(this.linked);
                    for (const tag of tags) byId.set(tag.id, tag);
                    this.tags = [...byId.values()];
                    this.tags.sort((a, b) =>
                        this.collator.compare(a.tagName, b.tagName),
                    );
                    this.refreshLists();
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

    private refreshLists(): void {
        const categories = new Set(this.selectedCategories);
        const source: Tag[] = [];
        const target: Tag[] = [];
        for (const tag of this.tags) {
            if (categories.size && !categories.has(tag.tracklistTagType))
                continue;
            (this.linked.has(tag.id) ? target : source).push(tag);
        }
        this.source.set(source);
        this.target.set(target);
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
        this.ref.close(
            added.length || removed.length ? { added, removed } : undefined,
        );
    }
}
