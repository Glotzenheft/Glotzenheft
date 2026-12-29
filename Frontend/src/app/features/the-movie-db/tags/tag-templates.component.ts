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
import { Component, DestroyRef, inject, input, output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DialogService } from '@openng/optimus-ui/dynamicdialog';
import { RouterLink } from '@angular/router';
import { Tooltip } from '@openng/optimus-ui/tooltip';
import { take } from 'rxjs';
import { TRACKLIST_TAG_URLS } from '../../../core/constants/urls.constants';
import { TagTemplate } from './tracklist-tag/models/tag-template';
import { openTemplateEditor } from './tracklist-tag/components/tracklist-tag-assignment-dialog/tracklist-tag-assignment-dialog.component';

@Component({
    selector: 'app-tag-templates',
    imports: [RouterLink, Tooltip],
    templateUrl: './tag-templates.component.html',
    styleUrls: ['./tag-cards.css', './tag-templates.component.css'],
})
export class TagTemplatesComponent {
    readonly access = inject(FeatureAccess);
    readonly detail = TRACKLIST_TAG_URLS.templateDetail;
    private readonly dialogs = inject(DialogService);
    private readonly destroyRef = inject(DestroyRef);
    readonly templates = input.required<TagTemplate[]>();
    readonly total = input.required<number>();
    readonly changed = output<void>();

    create(): void {
        const ref = openTemplateEditor(this.dialogs, []);
        if (!ref) return;
        const unregister = this.destroyRef.onDestroy(() => ref.destroy());
        ref.onClose.pipe(take(1), takeUntilDestroyed(this.destroyRef)).subscribe(saved => {
            unregister();
            if (saved) this.changed.emit();
        });
    }
}
