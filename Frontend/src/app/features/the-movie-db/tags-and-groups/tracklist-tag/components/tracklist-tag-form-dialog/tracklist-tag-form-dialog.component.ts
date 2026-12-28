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

import { SfwService } from '../../../../../../core/settings/sfw.service';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormBuilder, FormControl, ReactiveFormsModule, Validators} from '@angular/forms';

import {InputTextModule} from '@openng/optimus-ui/inputtext';
import {SelectModule} from '@openng/optimus-ui/select';
import {ColorPickerModule} from '@openng/optimus-ui/colorpicker';
import {CheckboxModule} from '@openng/optimus-ui/checkbox';
import {InputNumberModule} from '@openng/optimus-ui/inputnumber';
import {ButtonModule} from '@openng/optimus-ui/button';
import {TracklistTagService} from '../../services/tracklist-tag.service';
import {DynamicDialogConfig, DynamicDialogRef} from '@openng/optimus-ui/dynamicdialog';
import {TracklistTagType} from '../../models/tracklist-tag-type.enum';
import {TracklistTagResponseDto} from '../../models/response/tracklist-tag-response.dto';
import {CreateTracklistTagRequestDto} from '../../models/request/create-tracklist-tag-request.dto';
import {UpdateTracklistTagRequestDto} from '../../models/request/update-tracklist-tag-request.dto';
import {TextareaModule} from '@openng/optimus-ui/textarea';
import {Tooltip} from '@openng/optimus-ui/tooltip';
import {TRACKLIST_TAG_TYPE_OPTIONS} from '../../models/constants/tracklist-tag-type.constants';
import {MessageService} from '@openng/optimus-ui/api';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-tracklist-tag-form-dialog',
    standalone: true,
    imports: [
        CommonModule,
        ReactiveFormsModule,
        InputTextModule,
        SelectModule,
        ColorPickerModule,
        CheckboxModule,
        TextareaModule,
        InputNumberModule,
        ButtonModule,
        Tooltip
    ],
    templateUrl: './tracklist-tag-form-dialog.component.html',
    styleUrl: './tracklist-tag-form-dialog.component.css'
})
export class TracklistTagFormDialogComponent implements OnInit{
    readonly sfw = inject(SfwService);
    private readonly fb = inject(FormBuilder);
    private readonly tracklistTagService = inject(TracklistTagService);
    private readonly dialogRef = inject(DynamicDialogRef);
    private readonly dialogConfig = inject(DynamicDialogConfig);
    private readonly messageService = inject(MessageService);

    isSaving = signal(false);
    isUpdateMode = signal(false);
    tagIdToUpdate = signal<number | null>(null);

    typeOptions = TRACKLIST_TAG_TYPE_OPTIONS;

    form = this.fb.group({
        tag_name: new FormControl<string>('', { validators: [Validators.required], nonNullable: true }),
        tracklist_tag_type: new FormControl<TracklistTagType>(TracklistTagType.OTHER, { validators: [Validators.required], nonNullable: true }),
        color: new FormControl<string | null>(null),
        description: new FormControl<string | null>(null),
        tracklist_id: new FormControl<number | null>(null),
        is_spoiler: new FormControl<boolean>(false, { nonNullable: true }),
        is_adult: new FormControl<boolean>(false, { nonNullable: true }),
    });

    ngOnInit(): void {
        // Daten auslesen, die beim Öffnen des Dialogs übergeben wurden
        const data = this.dialogConfig.data;

        if (data) {
            // UPDATE
            if (data.tag) {
                const tag: TracklistTagResponseDto = data.tag;
                this.isUpdateMode.set(true);
                this.tagIdToUpdate.set(tag.id);

                this.form.patchValue({
                    tag_name: tag.tagName,
                    tracklist_tag_type: tag.tracklistTagType as TracklistTagType,
                    description: tag.description,
                    is_spoiler: tag.isSpoiler,
                    is_adult: tag.isAdult,
                    color: tag.color ? tag.color : null
                });
            }

            // CREATE
            if (data.prefill) {
                if (data.prefill.tracklistId) {
                    this.form.controls.tracklist_id.setValue(data.prefill.tracklistId);
                }
                if (data.prefill.type) {
                    this.form.controls.tracklist_tag_type.setValue(data.prefill.type);
                }
            }
        }
    }

    clearTracklistId(): void {
        this.form.controls.tracklist_id.setValue(null);
    }

    save(): void {
        if (this.form.invalid) {
            this.form.markAllAsTouched();
            return;
        }

        this.isSaving.set(true);

        const formValues = this.form.getRawValue();

        let formattedColor = formValues.color;
        if (formattedColor && !formattedColor.startsWith('#')) {
            formattedColor = `#${formattedColor}`;
        }

        if (this.isUpdateMode() && this.tagIdToUpdate()) {
            // UPDATE
            const { tracklist_id, ...rest } = formValues;

            const updateDto: UpdateTracklistTagRequestDto = {
                ...rest,
                color: formattedColor
            };

            this.tracklistTagService.updateTag(this.tagIdToUpdate()!, updateDto).subscribe({
                next: (updatedTag) => {
                    this.messageService.add({ severity: 'success', summary: 'Erfolg', detail: 'Tag erfolgreich aktualisiert.' });
                    this.dialogRef.close(updatedTag);
                },
                error: (err) => {
                    this.messageService.add({ severity: 'error', summary: 'Fehler', detail: err.error?.detail || 'Der Tag konnte nicht aktualisiert werden.' });
                    this.isSaving.set(false);
                }
            });

        } else {
            // CREATE
            const createDto: CreateTracklistTagRequestDto = {
                ...formValues,
                color: formattedColor
            };

            this.tracklistTagService.createTag(createDto).subscribe({
                next: (newTag) => {
                    this.messageService.add({ severity: 'success', summary: 'Erfolg', detail: 'Tag erfolgreich erstellt.' });
                    this.dialogRef.close(newTag);
                },
                error: (err) => {
                    if (err.error?.status === 409) {
                        this.messageService.add({ severity: 'error', summary: 'Fehler', detail: 'Dieser Tag existiert bereits für diese Kategorie.' });
                    } else {
                        this.messageService.add({ severity: 'error', summary: 'Fehler', detail: 'Der Tag konnte nicht erstellt werden.' });
                    }

                    this.isSaving.set(false);
                }
            });
        }
    }

    cancel(): void {
        this.dialogRef.close();
    }

    onColorChange(event: Event): void {
        const input = event.target as HTMLInputElement;
        this.form.controls.color.setValue(input.value);
    }

    randomizeColor(): void {
        const hex = Math.floor(Math.random() * 0x1000000).toString(16).padStart(6, '0');
        this.form.controls.color.setValue('#' + hex);
    }

    clearColor(): void {
        this.form.controls.color.setValue(null);
    }
}
