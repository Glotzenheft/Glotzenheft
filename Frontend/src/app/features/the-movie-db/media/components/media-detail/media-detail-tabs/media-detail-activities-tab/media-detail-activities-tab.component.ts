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

import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { WatchActivityTableComponent } from '../../../../../activities/watch-activity/components/watch-activity-table/watch-activity-table.component';
import { MediaDetailStateService } from '../../../../services/media-detail-state.service';

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-media-detail-activities-tab',
  imports: [WatchActivityTableComponent],
  templateUrl: './media-detail-activities-tab.component.html',
  styleUrl: './media-detail-activities-tab.component.css'
})
export class MediaDetailActivitiesTabComponent {
    protected readonly state = inject(MediaDetailStateService);

}
