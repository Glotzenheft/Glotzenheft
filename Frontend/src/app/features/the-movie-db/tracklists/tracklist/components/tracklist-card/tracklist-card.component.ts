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
import { ImageCoverComponent, ImageGuardDirective } from '../../../../../../shared/image-guard';
import { SpoilerDirective } from '../../../../../../shared/spoiler.directive';
import { TracklistViewPreferences } from '../../../components/tracklist-view-preferences';
import { TracklistPosterSummaryComponent } from '../tracklist-poster-summary/tracklist-poster-summary.component';
import { formatSeasonLabel } from '../../utils/tracklist-season-label';
import { MediaType } from '../../../../media/models/enums/media-type.enum';
import { TracklistCardResponseDto } from '../../models/response/tracklist-card-response.dto';
import { DatePipe } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    EventEmitter,
    inject,
    Input,
    Output,
    signal,
    Type,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MenuItem, MessageService } from '@openng/optimus-ui/api';
import { Button } from '@openng/optimus-ui/button';
import { Card } from '@openng/optimus-ui/card';
import { DialogService, DynamicDialogRef } from '@openng/optimus-ui/dynamicdialog';
import { Image } from '@openng/optimus-ui/image';
import { SplitButton } from '@openng/optimus-ui/splitbutton';
import { Tooltip } from '@openng/optimus-ui/tooltip';
import { EMPTY, finalize, Observable, take } from 'rxjs';
import { MEDIA_DETAILS_URLS, TRACKLIST_TAG_URLS } from '../../../../../../core/constants/urls.constants';
import { LanguageNamePipe } from '../../../../../../shared/pipes/language-name/language-name.pipe';
import { MediaTypePipe } from '../../../../../../shared/pipes/media-type/media-type.pipe';
import { tracklistPosterPath, tracklistPosterUrl } from '../../utils/tracklist-poster';
import { TracklistTagFormDialogComponent } from '../../../../tags/tracklist-tag/components/tracklist-tag-form-dialog/tracklist-tag-form-dialog.component';
import { TRACKLIST_DIALOG_BREAKPOINTS, TAG_ASSIGNMENT_DIALOG_OPTIONS } from '../../models/constants/tracklist-dialog.constants';
import { TracklistTagAssignmentDialogComponent } from '../../../../tags/tracklist-tag/components/tracklist-tag-assignment-dialog/tracklist-tag-assignment-dialog.component';
import { openTagTableDialog } from '../../../../tags/tracklist-tag/components/tracklist-tag-table-dialog/tracklist-tag-table-dialog.component';
import { TracklistTagLightResponseDto } from '../../../../tags/tracklist-tag/models/response/tracklist-tag-light-response.dto';
import { applyTagChanges, TagChanges, TracklistTagAssociationService } from '../../../../tags/tracklist-tag/services/tracklist-tag-association.service';
import { TracklistResponseDto } from '../../models/response/tracklist-response.dto';
import { TracklistStatusEnum } from '../../models/enums/tracklist-status.enum';
import { TracklistService } from '../../services/tracklist.service';
import { parseTracklistDate } from '../../utils/tracklist-form.utils';

export function totalEpisodes(row: TracklistCardResponseDto): number | null {
    const first = row.tracklistSeasonFirstEpisodeNumber;
    const last = row.tracklistSeasonLastEpisodeNumber;
    return first != null && last != null ? last - first + 1 : row.mediaSeasonEpisodeCount;
}

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'app-tracklist-card',
    standalone: true,
    imports: [
        ImageCoverComponent, ImageGuardDirective,
        SpoilerDirective,
        Button,
        Card,
        DatePipe,
        TracklistPosterSummaryComponent,
        Image,
        LanguageNamePipe,
        MediaTypePipe,
        RouterLink,
        SplitButton,
        Tooltip,
    ],
    providers: [DialogService],
    templateUrl: './tracklist-card.component.html',
    styleUrl: './tracklist-card.component.css',
})
export class TracklistCardComponent {
    readonly access = inject(FeatureAccess);
    @Input({ required: true }) tracklist!: TracklistCardResponseDto;
    @Input() allowUnlink = false;
    @Input() disabled = false;
    @Output() unlink = new EventEmitter<void>();
    @Output() edit = new EventEmitter<void>();
    @Output() updated = new EventEmitter<TracklistResponseDto>();

    private readonly dialogs = inject(DialogService);
    private readonly tracklists = inject(TracklistService);
    private readonly associations = inject(TracklistTagAssociationService);
    private readonly messages = inject(MessageService, { optional: true });
    private readonly destroyRef = inject(DestroyRef);
    private readonly openRefs = new Set<DynamicDialogRef>();
    readonly busy = signal(false);
    readonly error = signal<string | null>(null);
    private readonly preferences = inject(TracklistViewPreferences, { optional: true });
    private readonly failedPosters = signal<string[]>([]);
    readonly mediaUrls = MEDIA_DETAILS_URLS;
    readonly MediaType = MediaType;
    readonly formatSeasonLabel = formatSeasonLabel;
    readonly totalEpisodes = totalEpisodes;
    readonly parseDate = parseTracklistDate;
    readonly tagUrls = TRACKLIST_TAG_URLS;
    readonly tagToolbarButtonTokens = {
        outlined: { primary: { borderColor: '{button.text.primary.color}' } },
    };

    constructor() {
        this.destroyRef.onDestroy(() => {
            for (const ref of this.openRefs) ref.destroy();
            this.openRefs.clear();
        });
    }

    readonly tagActions: MenuItem[] = [
        {
            label: 'Tag erstellen', visible: this.access.allowed('tags.create'),
            icon: 'pi pi-plus',
            command: () => this.createTag(),
        },
        {
            label: 'Als Vorlage speichern', visible: this.access.allowed('tags.manage_templates'),
            icon: 'pi pi-bookmark',
            command: () => this.open(
                TracklistTagAssignmentDialogComponent,
                { tags: this.tracklist.tags, templateMode: true },
                'Tag-Vorlage erstellen',
            ).subscribe(),
        },
    ];

    get displayTitle(): string {
        const field = this.preferences?.view().title ?? 'tracklistName';
        return this.tracklist[field]?.trim() || this.tracklist.mediaName?.trim()
            || this.tracklist.tracklistName || this.tracklist.mediaOriginalName || '–';
    }

    get posterPath(): string {
        return tracklistPosterPath({
            customPosterPath: this.tracklist.tracklistCustomPosterPath,
            seasonPosterPath: this.tracklist.mediaSeasonPosterPath,
            mediaPosterPath: this.tracklist.mediaPosterPath,
        }, this.preferences?.view().poster, this.failedPosters());
    }

    posterFailed(path: string): void {
        this.failedPosters.update(paths => [...paths, path]);
    }

    readonly imageUrl = tracklistPosterUrl;

    get elapsedText(): string {
        const date = parseTracklistDate(
            this.tracklist.tracklistFinishDateTime || this.tracklist.tracklistStartDateTime,
        );
        if (!date) return '–';
        const days = Math.ceil((Date.now() - date.getTime()) / 86400000);
        if (!this.tracklist.tracklistFinishDateTime) return `Vor ${days} Tagen gestartet.`;
        return `Seit ${days} Tagen ${this.tracklist.tracklistStatus === TracklistStatusEnum.DROPPED ? 'abgebrochen' : 'abgeschlossen'}.`;
    }

    positionTagMenu(button: SplitButton): void {
        const menu = button.menu?.container as HTMLElement | undefined;
        const anchor = button.el.nativeElement as
            | HTMLElement
            | undefined;
        if (!menu || !anchor) return;

        // Optimus UI emits onMenuShow before appending the overlay to body.
        // Avoid Optimus UI focusing an unpositioned overlay and scrolling the page.
        // Measure after the overlay has moved to body and its content has rendered.
        menu.style.visibility = 'hidden';
        for (const property of [
            '--tracklist-menu-top',
            '--tracklist-menu-left',
            '--tracklist-menu-max-height',
            '--tracklist-menu-max-width',
        ])
            menu.style.removeProperty(property);
        queueMicrotask(() => {
            if (!menu.isConnected) return;
            const bounds = anchor.getBoundingClientRect();
            const margin = 8;
            const gap = 4;
            const viewport = window.visualViewport;
            const viewportTop = viewport?.offsetTop ?? 0;
            const viewportLeft = viewport?.offsetLeft ?? 0;
            const viewportHeight = viewport?.height ?? window.innerHeight;
            const viewportWidth = viewport?.width ?? window.innerWidth;
            const below = Math.max(
                0,
                viewportTop + viewportHeight - bounds.bottom - margin - gap,
            );
            const above = Math.max(0, bounds.top - viewportTop - margin - gap);
            const naturalHeight = Math.max(
                menu.scrollHeight,
                menu.offsetHeight,
            );
            const openAbove = naturalHeight > below && above > below;
            const available = openAbove ? above : below;
            const height = Math.min(naturalHeight, available);
            const width = Math.min(
                menu.offsetWidth,
                viewportWidth - 2 * margin,
            );
            const top = openAbove
                ? bounds.top - gap - height
                : bounds.bottom + gap;
            const left = Math.max(
                viewportLeft + margin,
                Math.min(
                    bounds.left,
                    viewportLeft + viewportWidth - margin - width,
                ),
            );

            menu.style.setProperty(
                '--tracklist-menu-top',
                `${top + window.scrollY}px`,
            );
            menu.style.setProperty(
                '--tracklist-menu-left',
                `${left + window.scrollX}px`,
            );
            menu.style.setProperty(
                '--tracklist-menu-max-height',
                `${available}px`,
            );
            menu.style.setProperty(
                '--tracklist-menu-max-width',
                `${viewportWidth - 2 * margin}px`,
            );
            menu.style.transformOrigin = openAbove ? 'bottom' : 'top';
            menu.style.visibility = 'visible';
            menu.querySelector<HTMLElement>('[role="menu"]')?.focus({
                preventScroll: true,
            });
        });
    }

    createTag(): void {
        if (this.busy()) return;
        const id = this.tracklist.id;
        this.open<TracklistTagLightResponseDto>(
            TracklistTagFormDialogComponent,
            { prefill: { tracklistId: id } },
            'Neuen Tag erstellen',
        ).subscribe((tag) => {
            if (tag && this.tracklist.id === id) this.refresh();
        });
    }

    manageTags(): void {
        if (this.busy()) return;
        const id = this.tracklist.id;
        this.open<boolean>(
            TracklistTagAssignmentDialogComponent,
            {
                tags: this.tracklist.tags,
                save: (changes: TagChanges) => applyTagChanges(this.associations, id, changes),
            },
            'Tags verwalten',
        ).subscribe((saved) => {
            if (saved && this.tracklist.id === id) this.refresh();
        });
    }

    refresh(): void {
        if (!this.busy())
            this.runRequest(this.tracklists.getTracklist(this.tracklist.id));
    }

    private runRequest(request: Observable<TracklistResponseDto>): void {
        const id = this.tracklist.id;
        this.busy.set(true);
        this.error.set(null);
        request
            .pipe(
                takeUntilDestroyed(this.destroyRef),
                finalize(() => this.busy.set(false)),
            )
            .subscribe({
                next: (tracklist) => {
                    if (this.tracklist.id === id) this.updated.emit(tracklist);
                },
                error: () =>
                    this.error.set(
                        'Die Tags konnten nicht aktualisiert werden. Bitte lade die Trackliste erneut.',
                    ),
            });
    }

    async copyTagIds(): Promise<void> {
        if (!this.tracklist.tags.length) return;
        try {
            await navigator.clipboard.writeText(
                this.tracklist.tags.map((tag) => tag.id).join(','),
            );
            this.messages?.add({
                severity: 'success',
                summary: 'Erfolg',
                detail: 'Tag-IDs in Zwischenablage kopiert.',
            });
        } catch {
            this.messages?.add({
                severity: 'error',
                summary: 'Fehler',
                detail: 'Die Tag-IDs konnten nicht kopiert werden.',
            });
        }
    }

    openTagTable(): void {
        openTagTableDialog(this.dialogs, this.destroyRef, this.tracklist.tags ?? []);
    }

    private open<T>(
        component: Type<unknown>,
        data: unknown,
        header: string,
    ): Observable<T | undefined> {
        const ref = this.dialogs.open(component, {
            styleClass: 'glass-dialog',
            data,
            header,
            modal: true,
            closable: true,
            closeOnEscape: true,
            dismissableMask: false,
            draggable: false,
            width: '60vw',
            style: { maxWidth: '64rem', maxHeight: 'calc(100dvh - 1rem)' },
            contentStyle: { overflow: 'auto' },
            ...(component === TracklistTagAssignmentDialogComponent ? {
                ...TAG_ASSIGNMENT_DIALOG_OPTIONS,
                ariaLabelledBy: (data as { templateMode?: boolean }).templateMode ? 'template-editor-title' : 'tag-editor-title',
            } : {}),
            breakpoints: TRACKLIST_DIALOG_BREAKPOINTS,
        });
        if (!ref) return EMPTY;
        this.openRefs.add(ref);
        ref.onClose
            .pipe(take(1), takeUntilDestroyed(this.destroyRef))
            .subscribe(() => this.openRefs.delete(ref));
        return ref.onClose.pipe(take(1), takeUntilDestroyed(this.destroyRef));
    }
}
