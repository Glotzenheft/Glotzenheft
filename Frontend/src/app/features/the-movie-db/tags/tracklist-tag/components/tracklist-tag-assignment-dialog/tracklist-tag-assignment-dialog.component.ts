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
import { FeatureAccess } from '../../../../../../core/auth/feature-access';
import { afterNextRender, Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormsModule, Validators } from '@angular/forms';
import { MultiSelect } from '@openng/optimus-ui/multiselect';
import { TRACKLIST_TAG_TYPE_OPTIONS } from '../../models/constants/tracklist-tag-type.constants';
import { TracklistTagType } from '../../models/tracklist-tag-type.enum';
import { AssignmentChangesComponent } from '../../../../tracklists/components/assignment-changes/assignment-changes.component';
import { Tooltip } from '@openng/optimus-ui/tooltip';
import {
    DialogService, DynamicDialogConfig, DynamicDialogRef,
} from '@openng/optimus-ui/dynamicdialog';
import { Skeleton } from '@openng/optimus-ui/skeleton';
import { PickList } from '@openng/optimus-ui/picklist';
import { TracklistTagTypeLabelPipe } from '../../../../../../shared/pipes/tracklist-tags/tracklist-tag-type-label.pipe';
import { TracklistTagLightResponseDto as Tag } from '../../models/response/tracklist-tag-light-response.dto';
import { TracklistTagService } from '../../services/tracklist-tag.service';

import { AssignmentSave } from '../../services/assignment-save';

import { InputText } from '@openng/optimus-ui/inputtext';
import { Textarea } from '@openng/optimus-ui/textarea';
import { finalize, take } from 'rxjs';
import { TagColorComponent } from '../tag-color.component';
import { TagTemplate } from '../../models/tag-template';
import {
    TAG_ASSIGNMENT_DIALOG_OPTIONS, TRACKLIST_DIALOG_SIZE, TRACKLIST_DIALOG_BREAKPOINTS
} from '../../../../tracklists/tracklist/models/constants/tracklist-dialog.constants';

interface TemplateRow {
    id: string;
    tagName: string;
    description: string | null;
    color: string | null;
    members: Tag[];
}

type PickerRow = Tag | TemplateRow;

export function openTemplateEditor(dialogs: DialogService, tags: Tag[], template?: TagTemplate, manage?: { category?: TracklistTagType }) {
    return dialogs.open(TracklistTagAssignmentDialogComponent, {
        ...TAG_ASSIGNMENT_DIALOG_OPTIONS,
        styleClass: 'glass-dialog',
        modal: true,
        duplicate: true,
        draggable: false,
        style: TRACKLIST_DIALOG_SIZE,
        breakpoints: TRACKLIST_DIALOG_BREAKPOINTS,
        ariaLabelledBy: 'template-editor-title',
        data: { tags, templateMode: true, template, manage },
    });
}

@Component({
    selector: 'app-tracklist-tag-assignment-dialog',
    providers: [DialogService],
    imports: [
        InputText, Textarea, TagColorComponent,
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
    readonly access = inject(FeatureAccess);
    get tooManyChanges() {
        return !this.templateMode && !this.access.allowed('tags.bulk') && this.added().length + this.removed().length > 1;
    }
    readonly assignment = new AssignmentSave();
    private readonly picker = viewChild(PickList);
    private readonly config: { tags: Tag[]; templateMode?: boolean; template?: TagTemplate; manage?: { category?: TracklistTagType } } =
        inject(DynamicDialogConfig).data;
    private readonly dialogs = inject(DialogService);
    private readonly ref = inject(DynamicDialogRef);
    private readonly destroyRef = inject(DestroyRef);
    private readonly api = inject(TracklistTagService);
    private readonly existing: Tag[] = this.config.tags;
    readonly templateMode = !!this.config.templateMode;
    readonly template: TagTemplate | undefined = this.config.template;
    readonly showTemplateFields = this.templateMode && !this.config.manage;
    readonly title = this.showTemplateFields
        ? (this.template ? 'Tag-Vorlage bearbeiten' : 'Tag-Vorlage erstellen') : 'Tags verwalten';
    name = this.template?.name ?? '';
    description = this.template?.description ?? '';
    readonly color = new FormControl(this.template?.color ?? null, Validators.pattern(/^#?[a-fA-F0-9]{6}$/));
    private templates: TagTemplate[] = [];
    readonly origins = new Map<number, string>();
    readonly error = signal('');
    private readonly original = new Set(this.existing.map((tag) => tag.id));
    readonly state = signal<'loading' | 'ready' | 'error'>('loading');
    readonly pasting = signal(false);
    readonly notice = signal('');
    readonly source = signal<PickerRow[]>([]);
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
    selectedCategories: TracklistTagType[] = this.config.manage?.category ? [this.config.manage.category] : [];
    descending = false;

    constructor() {
        const host = inject<ElementRef<HTMLElement>>(ElementRef);
        afterNextRender(() => host.nativeElement.querySelector<HTMLInputElement>(
            this.showTemplateFields ? '#template-name' : 'p-picklist input'
        )?.focus());
        this.refreshLists();
        if (!this.templateMode && this.access.allowed('tags.templates')) this.loadTemplates();
        this.api.getAllTags()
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

    selectSource(rows: PickerRow[]): void {
        const templates = rows.filter(row => 'members' in row);
        if (!templates.length) return;
        for (const template of templates) {
            for (const tag of template.members) {
                if (this.linked.has(tag.id)) continue;
                this.linked.set(tag.id, tag);
                this.origins.set(tag.id, template.tagName);
            }
        }
        this.updateSelection(true);
    }

    move(rows: PickerRow[], link: boolean): void {
        // Bulk actions only affect visible tags. Templates expand on explicit selection.
        for (const row of rows) {
            if ('members' in row) continue;
            if (link) {
                this.linked.set(row.id, row);
            } else {
                this.linked.delete(row.id);
                this.origins.delete(row.id);
            }
        }
        this.updateSelection(link);
    }

    private updateSelection(link: boolean): void {
        const picker = this.picker();
        if (picker && link) {
            picker.selectedItemsSource = picker.selectedItemsSource.filter(
                (row: PickerRow) => !('members' in row) && !this.linked.has(row.id),
            );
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
        this.refreshLists(false);
    }

    private ranked<T extends PickerRow>(tags: T[], query: string): T[] {
        if (!query) return tags;
        const rank = (tag: T) => {
            const name = tag.tagName.toLocaleLowerCase();
            if (name === query) return 0;
            if (name.startsWith(query)) return 1;
            return name.includes(query) ? 2 : 3;
        };
        return tags.sort((a, b) => rank(a) - rank(b));
    }

    private refreshLists(updateFilters = true): void {
        const categories = new Set(this.selectedCategories);
        const source: Tag[] = [];
        const target: Tag[] = [];
        for (const tag of this.tags) {
            if (categories.size && !categories.has(tag.tracklistTagType))
                continue;
            (this.linked.has(tag.id) ? target : source).push(tag);
        }
        const templates = this.availableTemplates(categories);
        this.source.set(this.ranked<PickerRow>([...templates, ...source], this.queries.source));
        this.target.set(this.ranked(target, this.queries.target));
        if (!updateFilters) return;
        // Optimus caches filtered rows separately for bulk actions.
        const picker = this.picker();
        if (picker && this.queries.source) picker.filter(this.source(), picker.SOURCE_LIST);
        if (picker && this.queries.target) picker.filter(this.target(), picker.TARGET_LIST);
    }

    private availableTemplates(categories: Set<TracklistTagType>): TemplateRow[] {
        if (!this.templates.length) return [];
        const available = new Map(this.tags.filter(tag => !this.linked.has(tag.id)).map(tag => [tag.id, tag]));
        const rows: TemplateRow[] = [];
        for (const template of this.templates) {
            const members = template.tags.map(tag => available.get(tag.id)).filter((tag): tag is Tag => !!tag);
            if (!members.length || (categories.size && !members.some(tag => categories.has(tag.tracklistTagType)))) continue;
            rows.push({
                id: 'template-' + template.id, tagName: template.name,
                description: template.description, color: template.color, members,
            });
        }
        return this.descending ? rows.reverse() : rows;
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
            this.addIds(ids);
        } catch {
            this.notice.set('Die Zwischenablage konnte nicht gelesen werden.');
        } finally {
            this.pasting.set(false);
        }
    }

    private addIds(ids: Set<number>): void {
        const added = this.tags.filter(
            (tag) => ids.has(tag.id) && !this.linked.has(tag.id),
        );
        if (!added.length) {
            this.notice.set('Keine neuen passenden Tags gefunden.');
            return;
        }
        this.move(added, true);
        this.notice.set(
            added.length === 1
                ? 'Ein Tag eingefügt.'
                : `${added.length} Tags eingefügt.`,
        );
    }

    private loadTemplates(): void {
        this.api.getTemplates().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: templates => {
                this.templates = templates;
                this.refreshLists();
            },
            error: () => this.error.set('Vorlagen konnten nicht geladen werden.'),
        });
    }

    saveAsTemplate(): void {
        const editor = openTemplateEditor(this.dialogs, [...this.linked.values()]);
        if (!editor) return;
        const unregister = this.destroyRef.onDestroy(() => editor.destroy());
        editor.onClose.pipe(take(1), takeUntilDestroyed(this.destroyRef)).subscribe(saved => {
            unregister();
            if (saved) {
                this.error.set('');
                this.loadTemplates();
                this.notice.set('Vorlage gespeichert.');
            }
        });
    }

    get canSaveTemplate(): boolean {
        return !!this.name.trim() && this.color.valid;
    }

    private saveTemplate(): void {
        if (!this.canSaveTemplate || this.assignment.saving()) return;
        this.error.set('');
        this.assignment.saving.set(true);
        const color = this.color.value;
        this.api.saveTemplate({
            name: this.name.trim(),
            description: this.description.trim() || null,
            color: color ? '#' + color.replace(/^#/, '') : null,
            tagIds: [...this.linked.keys()],
        }, this.template?.id).pipe(
            finalize(() => this.assignment.saving.set(false)),
            takeUntilDestroyed(this.destroyRef),
        ).subscribe({
            next: () => this.ref.close(true),
            error: err => this.error.set(err.status === 409
                ? 'Dieser Vorlagenname ist bereits vergeben.'
                : 'Vorlage konnte nicht gespeichert werden. Bitte prüfe die Auswahl.'),
        });
    }

    save(): void {
        if (this.tooManyChanges) return;
        if (this.templateMode) return this.saveTemplate();
        const added = this.added().map((tag) => tag.id);
        const removed = this.removed().map((tag) => tag.id);
        this.assignment.submit({ added, removed }, 'Tags');
    }
}
