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
import { ChangeDetectionStrategy, Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import { DynamicDialogConfig, DynamicDialogRef } from '@openng/optimus-ui/dynamicdialog';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { ButtonModule } from '@openng/optimus-ui/button';
import { TableModule } from '@openng/optimus-ui/table';
import { AccordionModule } from '@openng/optimus-ui/accordion';
import { TagModule } from '@openng/optimus-ui/tag';

import { getTagTextColor } from '../../utils/tracklist-tag.utils';
import { TracklistTagLightResponseDto } from '../../models/response/tracklist-tag-light-response.dto';
import {TracklistTagTypeLabelPipe} from '../../../../../../shared/pipes/tracklist-tags/tracklist-tag-type-label.pipe';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-tracklist-tag-unlink-dialog',
    imports: [
        CommonModule,
        ReactiveFormsModule,
        InputTextModule,
        ButtonModule,
        TableModule,
        AccordionModule,
        TagModule,
        TracklistTagTypeLabelPipe
    ],
    standalone: true,
    templateUrl: './tracklist-tag-unlink-dialog.component.html',
    styleUrl: './tracklist-tag-unlink-dialog.component.css'
})
export class TracklistTagUnlinkDialogComponent implements OnInit, OnDestroy {
    readonly access = inject(FeatureAccess);
    readonly tagTextColor = getTagTextColor;
    private dialogRef = inject(DynamicDialogRef);
    private dialogConfig = inject(DynamicDialogConfig);
    private destroy$ = new Subject<void>();

    public searchControl = new FormControl('');
    public searchQuery = signal('');

    private allTags = signal<TracklistTagLightResponseDto[]>([]);
    public selectedTags = signal<TracklistTagLightResponseDto[]>([]);
    public currentSelection: TracklistTagLightResponseDto[] = [];

    public availableTags = computed(() => {
        const filterValue = this.searchQuery().toLowerCase();
        let results = this.allTags();

        if (filterValue) {
            results = results.filter(tag =>
                tag.tagName?.toLowerCase().includes(filterValue) ||
                tag.description?.toLowerCase().includes(filterValue)
            );
        }

        const selectedIds = new Set(this.selectedTags().map(t => t.id));
        return results.filter(result => !selectedIds.has(result.id));
    });

    ngOnInit(): void {
        if (this.dialogConfig.data?.tags) {
            const sortedTags = [...this.dialogConfig.data.tags].sort((a, b) => (a.tagName || '').localeCompare(b.tagName || ''));
            this.allTags.set(sortedTags);
        }

        this.searchControl.valueChanges.pipe(
            takeUntil(this.destroy$)
        ).subscribe(value => {
            this.searchQuery.set(value || '');
        });
    }

    ngOnDestroy(): void {
        this.destroy$.next();
        this.destroy$.complete();
    }

    public onSelectionChange(selectedItems: TracklistTagLightResponseDto[]): void {
        if (selectedItems && selectedItems.length > 0) {
            this.selectedTags.update(current => {
                const existingIds = new Set(current.map(c => c.id));
                const newItems = selectedItems.filter(item => !existingIds.has(item.id));
                return [...current, ...newItems];
            });
            this.currentSelection = [];
        }
    }

    public removeFromSelection(tagId: number): void {
        this.selectedTags.update(current => current.filter(t => t.id !== tagId));
        this.currentSelection = this.currentSelection.filter(t => t.id !== tagId);
    }

    public toggleSelectAll(): void {
        const available = this.availableTags();
        if (available.length > 0) {
            this.onSelectionChange(available);
        }
    }

    public confirm(): void {
        if (!this.access.allowed('tags.bulk') && this.selectedTags().length > 1) return;
        this.dialogRef.close(this.selectedTags());
    }

    public cancel(): void {
        this.dialogRef.close(null);
    }
}
