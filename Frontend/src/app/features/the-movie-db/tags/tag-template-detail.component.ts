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

import { FeatureAccess } from '../../../core/auth/feature-access';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Dialog } from '@openng/optimus-ui/dialog';
import { DialogService } from '@openng/optimus-ui/dynamicdialog';
import { catchError, finalize, of, switchMap, take } from 'rxjs';
import { TRACKLIST_TAG_URLS } from '../../../core/constants/urls.constants';
import { DistributionChartComponent } from '../../../shared/charts/distribution-chart/distribution-chart.component';
import { SpoilerDirective } from '../../../shared/spoiler.directive';
import { TracklistTagLightResponseDto as Tag } from './tracklist-tag/models/response/tracklist-tag-light-response.dto';
import { TagHeaderComponent } from './tag-header.component';
import { openTemplateEditor } from './tracklist-tag/components/tracklist-tag-assignment-dialog/tracklist-tag-assignment-dialog.component';
import { openTagTableDialog } from './tracklist-tag/components/tracklist-tag-table-dialog/tracklist-tag-table-dialog.component';
import { TracklistTagOverviewComponent } from './tracklist-tag/components/tracklist-tag-overview/tracklist-tag-overview.component';
import { TRACKLIST_TAG_TYPE_OPTIONS } from './tracklist-tag/models/constants/tracklist-tag-type.constants';
import { TracklistTagOverviewResponseDto } from './tracklist-tag/models/response/tracklist-tag-overview-response.dto';
import { TagTemplate } from './tracklist-tag/models/tag-template';
import { TracklistTagType } from './tracklist-tag/models/tracklist-tag-type.enum';
import { TracklistTagService } from './tracklist-tag/services/tracklist-tag.service';

@Component({
    selector: 'app-tag-template-detail',
    imports: [RouterLink, SpoilerDirective, TagHeaderComponent, Dialog, DistributionChartComponent, TracklistTagOverviewComponent],
    providers: [DialogService],
    templateUrl: './tag-template-detail.component.html',
    styleUrl: './tag-template-detail.component.css',
})
export class TagTemplateDetailComponent {
    readonly access = inject(FeatureAccess);
    private readonly api = inject(TracklistTagService);
    private readonly router = inject(Router);
    private readonly dialogs = inject(DialogService);
    private readonly destroyRef = inject(DestroyRef);
    readonly overviewUrl = '/' + TRACKLIST_TAG_URLS.templates;
    readonly template = signal<TagTemplate | null>(null);
    readonly loading = signal(true);
    readonly busy = signal(false);
    readonly pending = signal<{ template: TagTemplate; tag?: Tag } | null>(null);
    readonly error = signal('');
    readonly categories = signal<TracklistTagType[]>([]);
    readonly actions = [
        { label: 'Tags verwalten', icon: 'pi pi-tags', command: () => {
            const template = this.template();
            if (template) this.edit(template, {});
        } },
        { label: 'Vorlage löschen', icon: 'pi pi-trash', command: () => {
            const template = this.template();
            if (template) this.confirmRemoval(template);
        } },
    ];

    readonly overview = computed<TracklistTagOverviewResponseDto>(() => {
        const tags = this.template()?.tags ?? [];
        const tagsByType = {} as TracklistTagOverviewResponseDto['tagsByType'];
        const countsByType = {} as TracklistTagOverviewResponseDto['countsByType'];
        for (const { value } of TRACKLIST_TAG_TYPE_OPTIONS) {
            tagsByType[value] = [];
            countsByType[value] = 0;
        }
        for (const tag of tags) {
            tagsByType[tag.tracklistTagType].push(tag);
            countsByType[tag.tracklistTagType]++;
        }
        return { total: tags.length, tagsByType, countsByType };
    });

    readonly entries = computed(() => TRACKLIST_TAG_TYPE_OPTIONS.map(({ value, label }, index) => ({
        key: value,
        name: label,
        value: this.overview().countsByType[value],
        color: `hsl(${(172 + index * 137) % 360}, 64%, 53%)`,
    })).filter(entry => entry.value > 0).sort((a, b) => b.value - a.value));

    constructor() {
        const route = inject(ActivatedRoute);
        route.paramMap.pipe(
            switchMap(params => {
                this.loading.set(true);
                this.error.set('');
                this.categories.set([]);
                this.pending.set(null);
                this.template.set(null);
                return this.api.getTemplate(Number(params.get('templateId'))).pipe(catchError(() => of(null)));
            }),
            takeUntilDestroyed(),
        ).subscribe(template => {
            this.template.set(template);
            this.loading.set(false);
        });
    }

    toggleCategory({ key, source }: { key: string; source: 'legend' | 'segment' }): void {
        const type = this.entries().find(entry => entry.key === key)?.key;
        if (!type) return;
        this.categories.update(current => {
            if (source === 'segment') return current.length === 1 && current[0] === type ? [] : [type];
            return current.includes(type) ? current.filter(item => item !== type) : [...current, type];
        });
    }

    private refresh(template: TagTemplate): void {
        if (this.template()?.id !== template.id) return;
        this.template.set(template);
        this.categories.update(current => current.filter(type => this.overview().countsByType[type] > 0));
    }

    showTable(template: TagTemplate): void {
        openTagTableDialog(this.dialogs, this.destroyRef, template.tags, 'Vorlagen-Tags');
    }

    edit(template: TagTemplate, manage?: { category?: TracklistTagType }): void {
        const ref = openTemplateEditor(this.dialogs, template.tags, template, manage);
        if (!ref) return;
        const unregister = this.destroyRef.onDestroy(() => ref.destroy());
        ref.onClose.pipe(take(1), takeUntilDestroyed(this.destroyRef)).subscribe(saved => {
            unregister();
            if (!saved || this.template()?.id !== template.id) return;
            this.busy.set(true);
            this.error.set('');
            this.api.getTemplate(template.id).pipe(
                finalize(() => this.busy.set(false)), takeUntilDestroyed(this.destroyRef),
            ).subscribe({
                next: updated => this.refresh(updated),
                error: () => this.error.set('Vorlage gespeichert. Bitte lade die Seite erneut.'),
            });
        });
    }

    confirmRemoval(template: TagTemplate, tag?: Tag): void {
        this.error.set('');
        this.pending.set({ template, tag });
    }

    unlink(template: TagTemplate, tagId: number): void {
        if (this.busy()) return;
        this.busy.set(true);
        this.error.set('');
        this.api.unlinkTemplateTag(template.id, tagId).pipe(
            finalize(() => this.busy.set(false)), takeUntilDestroyed(this.destroyRef),
        ).subscribe({
            next: updated => {
                if (this.pending()?.template.id === template.id) this.pending.set(null);
                this.refresh(updated);
            },
            error: () => this.error.set('Das Tag konnte nicht aus der Vorlage entfernt werden.'),
        });
    }

    remove(template: TagTemplate): void {
        if (this.busy()) return;
        this.busy.set(true);
        this.api.deleteTemplate(template.id).pipe(
            finalize(() => this.busy.set(false)), takeUntilDestroyed(this.destroyRef),
        ).subscribe({
            next: () => {
                if (this.template()?.id === template.id) void this.router.navigateByUrl(this.overviewUrl);
            },
            error: () => this.error.set('Die Vorlage konnte nicht gelöscht werden.'),
        });
    }
}
