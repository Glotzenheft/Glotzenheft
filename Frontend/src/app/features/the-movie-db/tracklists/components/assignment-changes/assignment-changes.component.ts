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

import { Component, computed, input, signal } from '@angular/core';
import { Button } from '@openng/optimus-ui/button';
import { Dialog } from '@openng/optimus-ui/dialog';
import { TracklistTagTypeLabelPipe } from '../../../../../shared/pipes/tracklist-tags/tracklist-tag-type-label.pipe';
import { TracklistTagLightResponseDto as Tag } from '../../../tags-and-groups/tracklist-tag/models/response/tracklist-tag-light-response.dto';
import { TracklistSearchResponseDto as Tracklist } from '../../tracklist/models/response/tracklist-search-response.dto';
import { seasonLabel } from '../../tracklist/utils/tracklist-season-label';

type Entry = Tag | Tracklist;

@Component({
    selector: 'app-assignment-changes',
    imports: [Button, Dialog, TracklistTagTypeLabelPipe],
    templateUrl: './assignment-changes.component.html',
    styleUrl: './assignment-changes.component.css',
})
export class AssignmentChangesComponent {
    readonly compact = input(false);
    readonly added = input.required<Entry[]>();
    readonly removed = input.required<Entry[]>();
    readonly visible = signal(false);
    readonly seasonLabel = seasonLabel;
    readonly groups = computed(() => [
        { title: 'Hinzugefügt', icon: 'pi-plus', items: this.added() },
        { title: 'Entfernt', icon: 'pi-minus', items: this.removed() },
    ]);

    isTag(item: Entry): item is Tag {
        return 'tagName' in item;
    }
}
