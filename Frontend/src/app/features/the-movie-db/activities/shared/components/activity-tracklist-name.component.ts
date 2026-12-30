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

import { FeatureAccess } from '../../../../../core/auth/feature-access';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { ActivityTracklistEditor } from '../activity-tracklist-editor.service';

@Component({
    selector: 'app-activity-tracklist-name',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [NgTemplateOutlet],
    template: `
        <ng-template #label>
            {{ name() }}
            @if (isRewatching()) {
                <i class="pi pi-replay" title="Rewatch" role="img" aria-label="Rewatch"></i>
            }
        </ng-template>
        @if (editor && (access.allowed('tracklists.update') || access.allowed('tracklists.delete'))) {
            <button type="button" aria-haspopup="dialog"
                    [attr.aria-label]="'Trackliste ' + name() + (isRewatching() ? ' (Rewatch)' : '') + ' bearbeiten'"
                    [disabled]="editor.busy()" (click)="editor.edit(tracklistId())">
                <ng-container [ngTemplateOutlet]="label" /> <i class="pi pi-pencil" aria-hidden="true"></i>
            </button>
        } @else {
            <ng-container [ngTemplateOutlet]="label" />
        }
    `,
    styles: `
        :host { min-width: 0; }
        button {
            max-width: 100%;
            padding: .35rem .65rem;
            border: 1px solid var(--glass-line);
            border-radius: 1rem;
            background: var(--glass-sheen);
            box-shadow: var(--glass-highlight);
            color: inherit;
            font: inherit;
            text-align: inherit;
            overflow-wrap: anywhere;
            cursor: pointer;
        }
        button:enabled:hover { background: var(--glass-hover); }
        button:focus-visible { outline: 2px solid currentColor; }
        button:disabled { opacity: .65; cursor: wait; }
        .pi-pencil { font-size: .75em; }
        .pi-replay { font-size: .9em; margin-inline: .25rem; }
    `,
})
export class ActivityTracklistNameComponent {
    readonly access = inject(FeatureAccess);
    readonly tracklistId = input.required<number>();
    readonly name = input.required<string>();
    readonly isRewatching = input.required<boolean>();
    // The watch table is also embedded on media and tag detail pages.
    protected readonly editor = inject(ActivityTracklistEditor, { optional: true });
}
