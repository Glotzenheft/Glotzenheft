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

import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ActivityTabsComponent} from "../../sharedCOMPONENTS/activity-tabs/activity-tabs.component";

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-activities-page',
    standalone: true,
    imports: [RouterOutlet, ActivityTabsComponent],
    templateUrl: './activities-page.component.html',
    styleUrls: ['./activities-page.component.css'],
})
export class ActivitiesPageComponent {}
