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

import { FeatureNoticeComponent } from '../../../../shared/feature-notice.component';
import { FeatureAccess } from '../../../../core/auth/feature-access';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DialogService } from '@openng/optimus-ui/dynamicdialog';
import { TracklistFormDialogService } from '../../tracklists/tracklist/services/tracklist-form-dialog.service';
import { ActivityTracklistEditor } from '../shared/activity-tracklist-editor.service';
import { Router, RouterOutlet } from '@angular/router';
import { TracklistActivityStateService } from '../tracklist-activity/services/tracklist-activity-state.service';
import { ActivityCache } from '../shared/activity-cache';
import { WATCH_ACTIVITY_STATE_PROVIDERS } from '../watch-activity/services/watch-activity-state.service';
import { ActivityTabsComponent } from '../shared/components/activity-tabs/activity-tabs.component';

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'app-activities-page',
    standalone: true,
    providers: [
        ActivityCache, TracklistActivityStateService, WATCH_ACTIVITY_STATE_PROVIDERS,
        DialogService, TracklistFormDialogService, ActivityTracklistEditor,
    ],
    imports: [FeatureNoticeComponent, RouterOutlet, ActivityTabsComponent],
    templateUrl: './activities-page.component.html',
})
export class ActivitiesPageComponent {
    private readonly router = inject(Router);
    readonly key = computed(() => {
        this.router.lastSuccessfulNavigation();
        return this.access.activityKey(this.router.routerState.snapshot.url.split(/[?#]/)[0].split('/').pop() ?? 'watched');
    });
    readonly access = inject(FeatureAccess);
}
