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

import { inject } from '@angular/core';
import { RedirectFunction, Router, Routes } from '@angular/router';
import { FeatureAccess } from '../../../core/auth/feature-access';
import { ACTIVITY_PATHS } from '../../../core/constants/paths.constants';
import { TMDB_SIDEBAR_URLS } from '../../../core/constants/urls.constants';
import { ActivitiesPageComponent } from './activities-page/activities-page.component';

const redirectTracklistEvent: RedirectFunction = ({ url, queryParams, fragment }) =>
    inject(Router).createUrlTree(['/' + TMDB_SIDEBAR_URLS.activities, ACTIVITY_PATHS.tracklists], {
        queryParams: { ...queryParams, eventType: url[0].path },
        fragment: fragment ?? undefined,
    });

export const ACTIVITIES_ROUTES: Routes = [{
    path: '',
    component: ActivitiesPageComponent,
    children: [
        { path: '', pathMatch: 'full', redirectTo: () => {
            const access = inject(FeatureAccess);
            const tabs = [ACTIVITY_PATHS.watched, ACTIVITY_PATHS.tracklists, ACTIVITY_PATHS.archive];
            return tabs.find(tab => access.allowed(access.activityKey(tab)))
                ?? tabs.find(tab => access.visible(access.activityKey(tab))) ?? ACTIVITY_PATHS.watched;
        } },
        {
            path: ACTIVITY_PATHS.watched,
            // Keep detail-only inputs independent of query parameters when routed directly.
            data: { media: undefined, tagId: undefined, showMediaFilter: true },
            loadComponent: () => import('./watch-activity/components/watch-activity-table/watch-activity-table.component')
                .then(m => m.WatchActivityTableComponent),
            title: 'Geschaute Episoden und Filme',
        },
        {
            path: ACTIVITY_PATHS.tracklists,
            loadComponent: () => import('./tracklist-activity/tracklist-activity.component')
                .then(m => m.TracklistActivityComponent),
            title: 'Tracklistenaktivitäten',
        },
        { path: 'started', pathMatch: 'full', redirectTo: redirectTracklistEvent },
        { path: 'completed', pathMatch: 'full', redirectTo: redirectTracklistEvent },
        {
            path: ACTIVITY_PATHS.archive,
            loadComponent: () => import('../media/archive/archive.component').then(m => m.ArchiveComponent),
            title: 'Mein Episodenarchiv',
        },
        {
            path: ACTIVITY_PATHS.seasonArchive,
            data: { archiveType: 'seasons' },
            loadComponent: () => import('../media/archive/archive.component').then(m => m.ArchiveComponent),
            title: 'Mein Staffelarchiv',
        },
    ],
}];
