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
import { SpoilerDirective } from '../../../../../../shared/spoiler.directive';
import {
    afterRenderEffect, ChangeDetectionStrategy, ChangeDetectorRef, Component, computed,
    effect, ElementRef, inject, Injector, Input, input, model, output, OnInit, signal, viewChild
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';

import { DialogService } from '@openng/optimus-ui/dynamicdialog';
import { Button } from '@openng/optimus-ui/button';

import { TracklistTagService } from '../../services/tracklist-tag.service';
import { FormsModule } from '@angular/forms';
import { InputText } from '@openng/optimus-ui/inputtext';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { SfwService } from '../../../../../../core/settings/sfw.service';
import { accountStorageKey, TAG_OVERVIEW_PREFIX, TAG_TEMPLATE_PREFIX } from '../../../../../../core/constants/device-preferences';
import { MultiSelect } from '@openng/optimus-ui/multiselect';
import { Slider } from '@openng/optimus-ui/slider';
import { Select } from '@openng/optimus-ui/select';
import { ActiveFilter, ActiveFiltersComponent } from '../../../../../../shared/components/active-filters/active-filters.component';
import { TRACKLIST_TAG_TYPE_LABELS, TRACKLIST_TAG_TYPE_OPTIONS } from '../../models/constants/tracklist-tag-type.constants';
import { TracklistTagOverviewResponseDto } from '../../models/response/tracklist-tag-overview-response.dto';
import { TracklistTagType } from '../../models/tracklist-tag-type.enum';
import { TracklistTagTypeLabelPipe } from '../../../../../../shared/pipes/tracklist-tags/tracklist-tag-type-label.pipe';
import { TracklistTagFormDialogComponent } from '../tracklist-tag-form-dialog/tracklist-tag-form-dialog.component';
import { Tooltip } from '@openng/optimus-ui/tooltip';
import { TRACKLIST_TAG_URLS } from '../../../../../../core/constants/urls.constants';

import { TagTemplatesComponent } from '../../../tag-templates.component';
import { TagTemplate } from '../../models/tag-template';

interface SortOption {
    field: 'name' | 'count';
    descending: boolean;
    label: string;
}

function normalizeTagName(name: string): string {
    return name.normalize('NFD').toLowerCase().replace(/[\p{M}\s]/gu, '').replaceAll('ß', 'ss');
}

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-tracklist-tag-overview',
    standalone: true,
    imports: [
        ActiveFiltersComponent, TagTemplatesComponent,
        SpoilerDirective,
        CommonModule, FormsModule, InputText, Select, MultiSelect, Slider, DialogModule,
        RouterModule,
        TracklistTagTypeLabelPipe,
        Button,
        Tooltip
    ],
    providers: [ DialogService ],
    templateUrl: './tracklist-tag-overview.component.html',
    styleUrls: ['../../../tag-cards.css', './tracklist-tag-overview.component.css']
})
export class TracklistTagOverviewComponent implements OnInit {
    readonly access = inject(FeatureAccess);
    readonly sfw = inject(SfwService);
    private tracklistTagService = inject(TracklistTagService);
    private dialogService: DialogService = inject(DialogService);
    readonly getTagDetailUrl = TRACKLIST_TAG_URLS.detail;

    readonly templateMode = inject(ActivatedRoute).snapshot.data['templateMode'] === true;
    readonly itemLabel = this.templateMode ? 'Vorlagen' : 'Tags';
    readonly countLabel = this.templateMode ? 'Tags' : 'Tracklisten';
    readonly templates = signal<TagTemplate[] | null>(null);
    readonly total = computed(() => this.templates()?.length ?? this.overview()?.total ?? 0);
    readonly overview = signal<TracklistTagOverviewResponseDto | null>(null);
    readonly isLoading = signal(true);
    readonly addTags = output<TracklistTagType>();
    readonly unlink = output<TagTemplate['tags'][number]>();
    readonly busy = input(false);
    private readonly injector = inject(Injector);
    linkedOnly = false;

    @Input() set linkedOverview(data: TracklistTagOverviewResponseDto) {
        this.linkedOnly = true;
        this.overview.set(data);
        this.finishLoading();
    }

    private readonly changes = inject(ChangeDetectorRef);
    private readonly grid = viewChild<ElementRef<HTMLElement>>('grid');
    readonly previewLimit = signal(2);
    readonly expanded = signal(new Set<TracklistTagType>());
    readonly sortBy = signal<'name' | 'count'>('name');
    readonly descending = signal(false);
    readonly sortOptions: SortOption[] = [
        { field: 'name', descending: false, label: 'Name · A bis Z' },
        { field: 'name', descending: true, label: 'Name · Z bis A' },
        { field: 'count', descending: false, label: 'Wenigste ' + this.countLabel + ' zuerst' },
        { field: 'count', descending: true, label: 'Meiste ' + this.countLabel + ' zuerst' }
    ];
    readonly selectedSort = computed(() => this.sortOptions.find(option =>
        option.field === this.sortBy() && option.descending === this.descending()
    )!);
    readonly minCount = signal<number | null>(null);
    readonly maxCount = signal<number | null>(null);
    readonly highestCount = computed(() => {
        if (this.templateMode) return this.templates()?.reduce((n, item) => Math.max(n, item.tags.length), 0) ?? 0;
        let highest = 0;
        for (const tags of Object.values(this.overview()?.tagsByType ?? {})) {
            for (const tag of tags) highest = Math.max(highest, tag.tracklistCounter);
        }
        return highest;
    });
    readonly countRange = computed(() => {
        const highest = this.highestCount();
        const lower = Math.min(highest, Math.max(0, Math.round(this.minCount() ?? 0)));
        const upper = Math.min(highest, Math.max(lower, Math.round(this.maxCount() ?? highest)));
        return [lower, upper];
    });
    readonly invalidRange = computed(() => {
        const min = this.minCount();
        const max = this.maxCount();
        return [min, max].some(n => n !== null && (!Number.isSafeInteger(n) || n < 0))
            || (min !== null && max !== null && min > max);
    });
    readonly searching = signal(false);
    readonly filtersOpen = signal(false);
    readonly search = signal('');
    readonly selectedCategories = model<TracklistTagType[]>([]);
    readonly spoiler = signal<boolean | null>(null);
    readonly adult = signal<boolean | null>(null);
    readonly spoilerOptions = [
        { label: 'Nur Spoiler', value: true },
        { label: 'Ohne Spoiler', value: false }
    ];
    readonly adultOptions = [
        { label: 'Nur 18+', value: true },
        { label: 'Ohne 18+', value: false }
    ];

    private readonly categoryCounts = computed<Partial<Record<TracklistTagType, number>>>(() => {
        if (!this.templateMode) return this.overview()?.countsByType ?? {};
        const counts: Partial<Record<TracklistTagType, number>> = {};
        for (const template of this.templates() ?? []) {
            for (const category of new Set(template.tags.map(tag => tag.tracklistTagType))) {
                counts[category] = (counts[category] ?? 0) + 1;
            }
        }
        return counts;
    });

    readonly categories = computed(() => TRACKLIST_TAG_TYPE_OPTIONS.map(({ label, value }) => ({
        label: `${label} (${this.categoryCounts()[value] ?? 0})`, value
    })));

    readonly activeFilters = computed(() => {
        const filters: ActiveFilter[] = this.selectedCategories().map(value => ({
            value, label: TRACKLIST_TAG_TYPE_LABELS[value]
        }));
        const spoiler = this.spoilerOptions.find(option => option.value === this.spoiler());
        const adult = this.adultOptions.find(option => option.value === this.adult());
        if (spoiler) filters.push({ value: 'spoiler', label: spoiler.label });
        if (adult && !this.sfw.restricted()) filters.push({ value: 'adult', label: adult.label });
        const min = this.minCount();
        const max = this.maxCount();
        if (min !== null) filters.push({ value: 'minCount', label: `${this.countLabel} ab ${min}` });
        if (max !== null) filters.push({ value: 'maxCount', label: `${this.countLabel} bis ${max}` });
        return filters;
    });
    readonly hasFilters = computed(() => this.activeFilters().length > 0);

    constructor() {
        // All categories share the same auto-fill grid. Measure its actual column count.
        afterRenderEffect(onCleanup => {
            const grid = this.grid()?.nativeElement;
            if (!grid || this.linkedOnly) return;

            const observer = new ResizeObserver(() => {
                const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
                this.previewLimit.set(2 * columns);
            });
            observer.observe(grid);
            onCleanup(() => observer.disconnect());
        });
    }

    private syncPreferences(key: string): void {
        try {
            const saved = JSON.parse(localStorage.getItem(key) ?? '{}');
            if (Array.isArray(saved?.categories)) {
                this.selectedCategories.set(Object.values(TracklistTagType).filter(type => saved.categories.includes(type)));
            }
            if (typeof saved?.spoiler === 'boolean') this.spoiler.set(saved.spoiler);
            if (!this.sfw.restricted() && typeof saved?.adult === 'boolean') this.adult.set(saved.adult);
            if (saved?.sortBy === 'count') this.sortBy.set('count');
            if (Number.isSafeInteger(saved?.minCount)) this.minCount.set(saved.minCount);
            if (Number.isSafeInteger(saved?.maxCount)) this.maxCount.set(saved.maxCount);
            if (this.invalidRange()) {
                this.minCount.set(null);
                this.maxCount.set(null);
            }
            this.descending.set(saved?.descending === true);
        } catch {
            // Keep defaults if preferences are unavailable or invalid.
        }

        effect(() => {
            if (this.invalidRange()) return;
            const preferences = {
                minCount: this.minCount(),
                maxCount: this.maxCount(),
                sortBy: this.sortBy(),
                categories: this.selectedCategories(),
                spoiler: this.spoiler(),
                adult: this.adult(),
                descending: this.descending()
            };
            try {
                localStorage.setItem(key, JSON.stringify(preferences));
            } catch {
                // Filters still work if storage is blocked or full.
            }
        }, { injector: this.injector });
    }

    toggleGroup(type: TracklistTagType): void {
        const expanded = new Set(this.expanded());
        if (expanded.has(type)) expanded.delete(type);
        else expanded.add(type);
        this.expanded.set(expanded);
    }

    toggleSearch(open: boolean, focusTarget: HTMLElement): void {
        if (!open) this.search.set('');
        this.searching.set(open);
        this.changes.detectChanges();
        focusTarget.focus({ preventScroll: true });
    }

    private readonly groups = computed(() => {
        const overview = this.overview();
        if (!overview) return [];

        return Object.values(TracklistTagType).filter(type => !this.linkedOnly || overview.tagsByType[type].length).map(type => ({
            type,
            tags: overview.tagsByType[type]
                .map(tag => ({ ...tag, searchName: normalizeTagName(tag.tagName) }))
                .sort((a, b) => a.tagName.localeCompare(b.tagName, 'de'))
        }));
    });

    selectSort(option: SortOption): void {
        this.sortBy.set(option.field);
        this.descending.set(option.descending);
    }

    private readonly sortedGroups = computed(() => {
        const descending = this.descending();
        if (this.sortBy() === 'count') {
            const direction = descending ? -1 : 1;
            return this.groups().map(({ type, tags }) => ({
                type,
                tags: [...tags].sort((a, b) => direction * (a.tracklistCounter - b.tracklistCounter))
            }));
        }
        return descending
            ? this.groups().map(({ type, tags }) => ({ type, tags: [...tags].reverse() }))
            : this.groups();
    });

    readonly searchQuery = computed(() => normalizeTagName(this.search()));
    readonly matchingCount = computed(() => {
        if (!this.searchQuery() && !this.hasFilters()) return null;
        if (this.templateMode) return this.visibleTemplates().length;
        return this.groupedTags().reduce((total, group) => total + group.tags.length, 0);
    });

    readonly visibleTemplates = computed(() => {
        const query = this.searchQuery();
        const categories = this.selectedCategories();
        const spoiler = this.spoiler();
        const adult = this.sfw.restricted() ? null : this.adult();
        const min = this.minCount() ?? 0;
        const max = this.maxCount() ?? Infinity;
        const direction = this.descending() ? -1 : 1;
        const byCount = this.sortBy() === 'count';
        return (this.templates() ?? []).filter(({ name, description, tags }) =>
            tags.length >= min && tags.length <= max
            && (!query || normalizeTagName(name + ' ' + (description ?? '')).includes(query))
            && (!categories.length || tags.some(tag => categories.includes(tag.tracklistTagType)))
            && (spoiler == null || tags.some(tag => tag.isSpoiler) === spoiler)
            && (adult == null || tags.some(tag => tag.isAdult) === adult)
        ).sort((a, b) => {
            const byName = a.name.localeCompare(b.name, 'de');
            return byCount ? direction * (a.tags.length - b.tags.length) || byName : direction * byName;
        });
    });

    readonly groupedTags = computed(() => {
        const query = this.searchQuery();
        const spoiler = this.spoiler();
        const adult = this.sfw.restricted() ? false : this.adult();
        const min = this.minCount();
        const max = this.maxCount();
        const categories = this.selectedCategories();
        const groups = this.sortedGroups().filter(group => !categories.length || categories.includes(group.type));
        if (!query && spoiler == null && adult == null && min === null && max === null) return groups;

        return groups.map(({ type, tags }) => ({
            type,
            tags: tags.filter(tag => tag.searchName.includes(query)
                && (min === null || tag.tracklistCounter >= min)
                && (max === null || tag.tracklistCounter <= max)
                && (spoiler == null || tag.isSpoiler === spoiler)
                && (adult == null || tag.isAdult === adult))
        })).filter(group => group.tags.length > 0);
    });

    setCountRange([min, max]: number[]): void {
        this.minCount.set(min === 0 ? null : min);
        this.maxCount.set(max === this.highestCount() ? null : max);
    }

    removeFilter(value: string): void {
        switch (value) {
            case 'spoiler': this.spoiler.set(null); break;
            case 'adult': this.adult.set(null); break;
            case 'minCount': this.minCount.set(null); break;
            case 'maxCount': this.maxCount.set(null); break;
            default: this.selectedCategories.update(types => types.filter(type => type !== value));
        }
    }

    resetFilters(): void {
        this.search.set('');
        this.selectedCategories.set([]);
        this.spoiler.set(null);
        this.adult.set(null);
        this.minCount.set(null);
        this.maxCount.set(null);
    }

    ngOnInit(): void {
        if (this.linkedOnly) return;
        const key = accountStorageKey(this.templateMode ? TAG_TEMPLATE_PREFIX : TAG_OVERVIEW_PREFIX, this.sfw.restricted());
        if (key) this.syncPreferences(key);

        this.loadTags();
    }

    loadTags(): void {
        this.isLoading.set(true);
        const failed = () => {
            this.overview.set(null);
            this.templates.set(null);
            this.isLoading.set(false);
        };
        if (this.templateMode) {
            this.tracklistTagService.getTemplates().subscribe({
                next: templates => {
                    this.templates.set(templates);
                    this.finishLoading();
                },
                error: failed,
            });
        } else {
            this.tracklistTagService.getTagOverview().subscribe({
                next: overview => {
                    this.overview.set(overview);
                    this.finishLoading();
                },
                error: failed,
            });
        }
    }

    private finishLoading(): void {
        // A saved range can exceed the current maximum after links were removed.
        if ((this.minCount() ?? 0) > this.highestCount() || (this.maxCount() ?? 0) > this.highestCount()) {
            this.setCountRange(this.countRange());
        }
        this.isLoading.set(false);
    }

    openCreateDialog(type: TracklistTagType): void {
        const ref = this.dialogService.open(TracklistTagFormDialogComponent, {
            header: 'Neuen Tag erstellen',
            modal: true,
            width: '50vw',
            closable: true,
            contentStyle: {
                overflow: 'auto'
            },
            breakpoints: {
                '960px': '75vw',
                '640px': '90vw'
            },
            data: {
                prefill: { type }
            }
        });

        ref?.onClose.subscribe((result) => {
            if (result) {
                this.loadTags();
            }
        });
    }
}

// Keep router input binding separate from the embedded list's filters and data.
@Component({
    selector: 'app-tag-overview-page',
    imports: [TracklistTagOverviewComponent],
    template: '<app-tracklist-tag-overview />',
})
export class TagOverviewPageComponent {}
