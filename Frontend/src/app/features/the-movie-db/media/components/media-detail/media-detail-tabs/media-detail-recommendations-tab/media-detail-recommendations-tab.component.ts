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

import { ApiRecommendationComponent } from '../../../../../../../../features/media/mediaDetailsCOMPONENTS/api-recommendation/api-recommendation.component';
import { MediaDetailStateService } from '../../../../services/media-detail-state.service';
import { MediaType } from '../../../../models/enums/media-type.enum';
import { inject, ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-media-detail-recommendations-tab',
  imports: [ApiRecommendationComponent],
  templateUrl: './media-detail-recommendations-tab.component.html',
  styleUrl: './media-detail-recommendations-tab.component.css'
})
export class MediaDetailRecommendationsTabComponent {
    readonly state = inject(MediaDetailStateService, {optional:true});
    readonly movie = MediaType.MOVIE;

}
