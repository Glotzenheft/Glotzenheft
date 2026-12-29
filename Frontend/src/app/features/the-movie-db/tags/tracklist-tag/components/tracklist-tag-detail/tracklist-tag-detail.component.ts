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

import { FeatureAccess, tagStatistics } from '../../../../../../core/auth/feature-access';
import { FeatureNoticeComponent } from '../../../../../../shared/feature-notice.component';
import { effect, untracked, ChangeDetectionStrategy, Component, computed, inject, Input, OnChanges, signal, DestroyRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import {RouterModule, Router, ActivatedRoute, NavigationEnd} from '@angular/router';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { EMPTY, filter, finalize, map, startWith, Subscription, switchMap, take, tap } from 'rxjs';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DialogService } from '@openng/optimus-ui/dynamicdialog';
import { TabsModule } from '@openng/optimus-ui/tabs';
import { getMessageObject } from '../../../../../../shared/variables/message-vars';
import { MessageService } from '@openng/optimus-ui/api';
import { TagHeaderComponent } from '../../../tag-header.component';
import { Skeleton } from '@openng/optimus-ui/skeleton';
import { TracklistService } from '../../../../tracklists/tracklist/services/tracklist.service';
import { TracklistFormDialogService } from '../../../../tracklists/tracklist/services/tracklist-form-dialog.service';
import { DistributionChartComponent, DistributionEntry } from '../../../../../../shared/charts/distribution-chart/distribution-chart.component';
import { TracklistStatusEnum } from '../../../../tracklists/tracklist/models/enums/tracklist-status.enum';
import { ToggleSwitch } from '@openng/optimus-ui/toggleswitch';
import { FormsModule } from '@angular/forms';

import { TracklistTagService } from '../../services/tracklist-tag.service';
import { TracklistTagFormDialogComponent } from '../tracklist-tag-form-dialog/tracklist-tag-form-dialog.component';
import { TRACKLIST_TAG_URLS} from '../../../../../../core/constants/urls.constants';
import { TracklistTagTypeLabelPipe } from '../../../../../../shared/pipes/tracklist-tags/tracklist-tag-type-label.pipe';
import { WATCH_ACTIVITY_STATE_PROVIDERS } from '../../../../activities/watch-activity/services/watch-activity-state.service';
import { TracklistTagDetailStateService } from '../../services/tracklist-tag-detail-state.service';
import {TRACKLIST_TAG_PATHS} from '../../../../../../core/constants/paths.constants';
import { convertTracklistStatusIntoGerman } from '../../../../../../shared/variables/tracklist';
import { TracklistAssignmentDialogComponent } from '../../../../tracklists/tracklist/components/tracklist-assignment-dialog/tracklist-assignment-dialog.component';
import { TagChanges, TracklistTagAssociationService } from '../../services/tracklist-tag-association.service';
import { RATING_COLORS_PQ, TRACKLIST_STATUS_COLORS } from '../../../../../../core/constants/color.constants';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-tracklist-tag-detail',
    imports: [
        CommonModule, FeatureNoticeComponent,
        RouterModule,
        ButtonModule,
        TabsModule,
        TracklistTagTypeLabelPipe,
        Skeleton,
        TagHeaderComponent,
        DistributionChartComponent,
        ToggleSwitch,
        FormsModule
    ],
    providers: [
        DialogService,
        TracklistFormDialogService,
        TracklistTagDetailStateService,
        WATCH_ACTIVITY_STATE_PROVIDERS,
    ],
    standalone: true,
    templateUrl: './tracklist-tag-detail.component.html',
    styleUrl: './tracklist-tag-detail.component.css'
})
export class TracklistTagDetailComponent implements OnChanges{
    private tracklistTagService = inject(TracklistTagService);
    private tracklistTagAssociationService = inject(TracklistTagAssociationService);
    private dialogService = inject(DialogService);
    private readonly messages = inject(MessageService);
    private readonly tracklists = inject(TracklistService);
    private readonly forms = inject(TracklistFormDialogService);
    private router = inject(Router);
    private route = inject(ActivatedRoute);

    @Input() tagId!: string;

    public state = inject(TracklistTagDetailStateService);

    private readonly destroyRef = inject(DestroyRef);
    private tagSubscription?: Subscription;
    readonly activeTab = toSignal(this.router.events.pipe(
        filter(event => event instanceof NavigationEnd),
        startWith(null),
        map(() => this.route.snapshot.firstChild?.routeConfig?.path ?? TRACKLIST_TAG_PATHS.tracklists),
    ), { requireSync: true });
    paths = TRACKLIST_TAG_PATHS;

    showUnratedTracklists = signal<boolean>(true);

    readonly overviewUrl = '/' + TRACKLIST_TAG_URLS.overview;
    readonly actions = computed(() => [
        {allowed:this.access.allowed('tags.update'), label: 'Tag bearbeiten', icon: 'pi pi-pencil', command: () => this.openEditDialog()},
        {allowed:this.access.allowed('tags.delete'), label: 'Tag löschen', icon: 'pi pi-trash', command: () => this.deleteTag()},
    ].filter(item => item.allowed));
    readonly feature = tagStatistics;
    readonly access = inject(FeatureAccess);
    readonly statistics = computed(() => this.access.canUse(this.feature) ? this.state.tagData()?.statistics : null);
    readonly totalTracklists = computed(() => this.statistics()?.totalTracklists ?? 0);
    private readonly decimal = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
    readonly averageRating = computed(() => {
        const average = this.statistics()?.averageRating;
        return average == null ? '–' : this.decimal.format(average);
    });

    readonly statuses = this.filterValues('status');
    readonly ratings = this.filterValues('rating');

    private filterValues(group: 'status' | 'rating') {
        const value = toSignal(this.route.queryParamMap.pipe(map(params => params.get(group))), { requireSync: true });
        return computed(() => value()?.split(',') ?? []);
    }

    toggleFilter(group: 'status' | 'rating', key: string, source: 'legend' | 'segment' | 'metric' = 'metric'): void {
        if (!this.access.allowed('tracklists.filters')) return;
        const current = group === 'status' ? this.statuses() : this.ratings();
        let next = [key];
        if (current.includes(key) && (source !== 'segment' || current.length === 1)) {
            next = current.filter(item => item !== key);
        } else if (source === 'legend') {
            // An exact score narrows the broad "rated" filter.
            const keep = group === 'rating' && key !== 'unrated'
                ? current.filter(item => item !== 'rated')
                : current;
            next = [...keep, key];
        }
        const excluded = this.route.snapshot.queryParamMap.get('exclude')?.split(',') ?? [];
        const remaining = excluded.filter(value => !next.includes(value) &&
            !(group === 'rating' && value === 'rated' && next.some(item => item !== 'unrated')));
        this.openTracklists({ [group]: next.join(',') || null, exclude: remaining.join(',') || null });
    }

    showAllTracklists(): void {
        this.openTracklists({ status: null, rating: null, mediaType: null, features: null, exclude: null, search: null });
    }

    private openTracklists(filters: Record<string, string | null>): void {
        void this.router.navigate([this.paths.tracklists], {
            relativeTo: this.route,
            queryParams: filters,
            queryParamsHandling: this.activeTab() === this.paths.tracklists ? 'merge' : '',
        });
    }

    readonly statusEntries = computed<DistributionEntry[]>(() => {
        const counts = this.statistics()?.statusDistribution;
        if (!counts) return [];
        return Object.values(TracklistStatusEnum)
            .filter(status => counts[status] > 0)
            .map(status => ({
                key: status,
                name: convertTracklistStatusIntoGerman(status),
                value: counts[status],
                color: TRACKLIST_STATUS_COLORS[status],
            }));
    });

    readonly ratingEntries = computed<DistributionEntry[]>(() => {
        const stats = this.statistics();
        if (!stats) return [];
        const entries = Object.entries(stats.ratingDistribution)
            .filter(([, count]) => count > 0)
            .sort(([a], [b]) => Number(b) - Number(a))
            .map(([rating, value]) => ({
                key: rating,
                name: rating + ' ★',
                value,
                color: RATING_COLORS_PQ[rating],
            }));
        if (this.showUnratedTracklists() && stats.unratedTracklists) {
            entries.push({key: 'unrated', name: 'Unbewertet', value: stats.unratedTracklists, color: RATING_COLORS_PQ['Keine']});
        }
        return entries;
    });

    readonly savingTracklists = this.state.savingTracklists;
    readonly cardError = signal('');

    constructor() {
        let previous: boolean | undefined;
        effect(() => {
            const allowed = this.access.canUse(this.feature);
            if (previous !== undefined && allowed !== previous) {
                untracked(() => this.loadTag());
            }
            previous = allowed;
        });
        this.state.manageRequested.pipe(takeUntilDestroyed()).subscribe(() => this.manageTracklists());
        this.state.cardAction.pipe(takeUntilDestroyed()).subscribe(({ type, id }) => {
            const tag = this.state.tagData();
            const row = tag?.tracklists.find(item => item.id === id);
            if (!tag || !row || this.savingTracklists()) return;

            this.savingTracklists.set(true);
            this.cardError.set('');
            const action = type === 'unlink'
                ? this.tracklistTagAssociationService.removeTracklistFromTag(tag.id, id).pipe(
                    tap({
                        next: () => {
                            this.state.pendingUnlink.set(null);
                            this.messages.add(getMessageObject('success', 'Verknüpfung entfernt',
                                `„${row.tracklistName}“ wurde aus dem Tag „${tag.tagName}“ entfernt.`));
                        },
                        error: () => this.messages.add(getMessageObject('error', 'Entfernen fehlgeschlagen',
                            'Die Trackliste konnte nicht aus dem Tag entfernt werden. Bitte versuche es erneut.')),
                    }),
                )
                : this.tracklists.getTracklist(id).pipe(
                    switchMap(tracklist => this.state.tagData() === tag
                        ? this.forms.open({ mode: 'edit', tracklist })
                        : EMPTY),
                    filter(result => !!result),
                    map(() => undefined),
                );
            action.pipe(
                switchMap(() => this.state.tagData() === tag
                    ? this.tracklistTagService.getTagWithTracklists(tag.id)
                    : EMPTY),
                takeUntilDestroyed(this.destroyRef),
                finalize(() => this.savingTracklists.set(false)),
            ).subscribe({
                next: updated => {
                    if (this.state.tagData() === tag) this.state.tagData.set(updated);
                },
                error: () => {
                    if (this.state.tagData() === tag && !this.state.pendingUnlink()) {
                        this.cardError.set('Die Trackliste konnte nicht aktualisiert werden. Bitte lade den Tag erneut.');
                    }
                },
            });
        });
    }

    ngOnChanges(): void {
        this.cardError.set('');
        this.loadTag();
    }

    loadTag(): void {
        this.state.isLoading.set(true);
        this.tagSubscription?.unsubscribe();
        this.tagSubscription = this.tracklistTagService.getTagWithTracklists(Number(this.tagId))
            .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: (tag) => {
                this.state.tagData.set(tag);
                this.state.isLoading.set(false);
            },
            error: (err) => {
                this.state.tagData.set(null);
                console.error('Fehler beim Laden des Tags!', err);
                this.state.isLoading.set(false);
            }
        });
    }

    onTabChange(newRoute: string | number | undefined): void {
        if (newRoute === undefined) return;
        const routeStr = newRoute.toString();
        void this.router.navigate([routeStr], { relativeTo: this.route });
    }

    openEditDialog(): void {
        const currentTag = this.state.tagData();
        if (!currentTag) return;

        const ref = this.dialogService.open(TracklistTagFormDialogComponent, {
            header: 'Tag bearbeiten',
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
                tag: currentTag
            }
        });

        ref?.onClose.subscribe((updatedTag) => {
            if (updatedTag) {
                this.loadTag();
            }
        });
    }


    manageTracklists(): void {
        const tag = this.state.tagData();
        if (!tag || this.savingTracklists()) return;

        const ref = this.dialogService.open(TracklistAssignmentDialogComponent, {
            header: 'Tracklisten verwalten',
            styleClass: 'glass-dialog',
            modal: true,
            closable: false,
            focusOnShow: false,
            draggable: false,
            closeOnEscape: false,
            width: 'min(64rem, 85vw)',
            style: { maxHeight: 'calc(100dvh - 1rem)' },
            contentStyle: { overflow: 'auto' },
            breakpoints: { '960px': '92vw', '640px': '96vw' },
            data: {
                tracklists: tag.tracklists,
                save: (changes: TagChanges) => this.tracklistTagAssociationService.updateTracklistsForTag(tag.id, changes),
            },
        });
        if (!ref) return;
        const unregister = this.destroyRef.onDestroy(() => ref.destroy());
        ref.onClose.pipe(take(1), takeUntilDestroyed(this.destroyRef)).subscribe((saved?: boolean) => {
            unregister();
            if (saved && this.state.tagData() === tag) this.loadTag();
        });
    }

    deleteTag(): void {
        if(confirm('Möchtest du diesen Tag wirklich löschen?')) {
            this.tracklistTagService.deleteTag(Number(this.tagId)).subscribe({
                next: () => {
                    void this.router.navigate(['/' + TRACKLIST_TAG_URLS.overview]);
                },
                error: (err) => console.error('Fehler beim Löschen', err)
            });
        }
    }
}
