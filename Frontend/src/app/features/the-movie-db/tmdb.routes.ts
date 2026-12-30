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

import {restoreTracklistPreferences} from './tracklists/components/tracklist-query';
import {analysisGuard} from '../../core/auth/feature-access';
import {Routes} from "@angular/router";
import {
    TMDB_SIDEBAR_PATHS,
    TRACKLIST_TAG_PATHS,
    MEDIA_DETAILS_PATHS,
} from "../../core/constants/paths.constants";

export const TMDB_ROUTES: Routes = [
    {
        path: '',
        children: [
            {
                path: TMDB_SIDEBAR_PATHS.dashboard,
                loadComponent: () => import('./dashboard/dashboard.component')
                    .then(m => m.DashboardComponent),
                title: 'Dashboard'
            },
            {
                path: TMDB_SIDEBAR_PATHS.analytics,
                canActivate: [analysisGuard],
                loadComponent: () => import('../../../features/user/user-start/user-start.component')
                    .then(m => m.UserStartComponent),
                title: 'Analyse'
            },
            {
                path: TMDB_SIDEBAR_PATHS.activities,
                loadChildren: () => import('./activities/activities.routes')
                    .then(m => m.ACTIVITIES_ROUTES),
            },
            {
                path: TMDB_SIDEBAR_PATHS.tracklists,
                canActivate: [restoreTracklistPreferences],
                loadComponent: () => import('./tracklists/components/tracklist-overview/tracklist-overview.component')
                    .then(m => m.TracklistOverviewComponent),
                title: 'Tracklisten'
            },
            {
                path: TMDB_SIDEBAR_PATHS.tags,
                loadComponent: () => import('./tags/tags.component').then(m => m.TagsComponent),
                children: [
                    {
                        path: '',
                        pathMatch: 'full',
                        loadComponent: () => import('./tags/tracklist-tag/components/tracklist-tag-overview/tracklist-tag-overview.component')
                            .then(m => m.TagOverviewPageComponent),
                        title: 'Tags',
                    },
                    {
                        path: TRACKLIST_TAG_PATHS.templates,
                        loadComponent: () => import('./tags/tracklist-tag/components/tracklist-tag-overview/tracklist-tag-overview.component')
                            .then(m => m.TagOverviewPageComponent),
                        data: { templateMode: true },
                        title: 'Tag-Vorlagen',
                    }
                ]
            },
            {
                path: `${TMDB_SIDEBAR_PATHS.tags}/${TRACKLIST_TAG_PATHS.templates}/:templateId`,
                loadComponent: () => import('./tags/tag-template-detail.component').then(m => m.TagTemplateDetailComponent),
                title: 'Tag-Vorlage',
            },
            {
                path: `${TMDB_SIDEBAR_PATHS.tags}/${TRACKLIST_TAG_PATHS.detail}`,
                loadChildren: () => import('./tags/tracklist-tag/components/tracklist-tag-detail/tracklist-tag-detail.routes')
                    .then(m => m.TRACKLIST_TAG_DETAIL_ROUTES),
                title: 'Tag-Details',
            },
            {
                path: TMDB_SIDEBAR_PATHS.calendar,
                loadComponent: () => import('./calendar/calendar.component')
                    .then(m => m.CalendarComponent),
                title: 'Glotzkalender'
            },
            {
                path: TMDB_SIDEBAR_PATHS.customMedia,
                loadComponent: () => import('./custom-media/custom-media.component')
                    .then(m => m.CustomMediaComponent),
                title: 'Eigene Medien'

            },
            {
                path: `${MEDIA_DETAILS_PATHS.base}/${MEDIA_DETAILS_PATHS.mediaType}/${MEDIA_DETAILS_PATHS.mediaId}`,
                loadChildren: () => import('./media/components/media-detail/media-detail.routes')
                    .then(m => m.MEDIA_DETAIL_ROUTES),
                title: 'Medien'
            },
        ]
    }
]
