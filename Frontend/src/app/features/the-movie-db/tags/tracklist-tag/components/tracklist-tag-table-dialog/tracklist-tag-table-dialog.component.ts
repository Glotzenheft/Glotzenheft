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

import { SpoilerDirective } from '../../../../../../shared/spoiler.directive';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { take } from 'rxjs';
import { Tooltip } from '@openng/optimus-ui/tooltip';
import { TRACKLIST_DIALOG_BREAKPOINTS, TRACKLIST_DIALOG_SIZE } from '../../../../tracklists/tracklist/models/constants/tracklist-dialog.constants';
import { RouterLink } from '@angular/router';
import { MessageService } from '@openng/optimus-ui/api';
import { Button } from '@openng/optimus-ui/button';
import { DialogService, DynamicDialogConfig, DynamicDialogRef } from '@openng/optimus-ui/dynamicdialog';
import { TRACKLIST_TAG_URLS } from '../../../../../../core/constants/urls.constants';
import { TracklistTagLightResponseDto } from '../../models/response/tracklist-tag-light-response.dto';
import { groupTagsByCategory } from '../../utils/tracklist-tag.utils';

export interface TracklistTagTableDialogData {
    tags: TracklistTagLightResponseDto[];
}

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-tracklist-tag-table-dialog',
    standalone: true,
    imports: [SpoilerDirective, Button, RouterLink, Tooltip],
    templateUrl: './tracklist-tag-table-dialog.component.html',
    styleUrl: './tracklist-tag-table-dialog.component.css',
})
export class TracklistTagTableDialogComponent {
    private readonly dialogConfig = inject(DynamicDialogConfig);
    private readonly dialogRef = inject(DynamicDialogRef);
    private readonly messageService = inject(MessageService, { optional: true });

    readonly title = this.dialogConfig.header ?? 'Tracklisten-Tags';
    readonly tags = (this.dialogConfig.data as TracklistTagTableDialogData | undefined)?.tags ?? [];
    readonly categories = computed(() => groupTagsByCategory(this.tags));
    readonly tagUrls = TRACKLIST_TAG_URLS;

    async copyTagIds(tags: TracklistTagLightResponseDto[]): Promise<void> {
        if (!tags.length) return;
        try {
            await navigator.clipboard.writeText(tags.map((tag) => tag.id).join(','));
            this.messageService?.add({
                severity: 'success',
                summary: 'Erfolg',
                detail: 'Tag-IDs in Zwischenablage kopiert.',
            });
        } catch {
            this.messageService?.add({
                severity: 'error',
                summary: 'Fehler',
                detail: 'Die Tag-IDs konnten nicht kopiert werden.',
            });
        }
    }

    close(): void {
        this.dialogRef.close();
    }
}

export function openTagTableDialog(
    dialogs: DialogService, destroyRef: DestroyRef, tags: TracklistTagLightResponseDto[], header = 'Tracklisten-Tags',
): void {
    const ref = dialogs.open(TracklistTagTableDialogComponent, {
        data: { tags }, header, showHeader: false, ariaLabelledBy: 'tag-table-title',
        styleClass: 'glass-dialog', modal: true, closeOnEscape: true, draggable: false,
        style: TRACKLIST_DIALOG_SIZE, breakpoints: TRACKLIST_DIALOG_BREAKPOINTS,
        contentStyle: { overflow: 'auto' },
    });
    if (!ref) return;
    const unregister = destroyRef.onDestroy(() => ref.destroy());
    ref.onClose.pipe(take(1), takeUntilDestroyed(destroyRef)).subscribe(() => unregister());
}
