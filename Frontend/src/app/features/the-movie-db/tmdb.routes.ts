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
import {Routes} from "@angular/router";
import {
    TMDB_SIDEBAR_PATHS,
    TRACKLIST_TAG_PATHS,
    TRACKLIST_TAG_FILTER_PATHS,
    GROUPS_PATHS,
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
                loadComponent: () => import('../../../features/user/user-start/user-start.component')
                    .then(m => m.UserStartComponent),
                title: 'Analyse'
            },
            {
                path: TMDB_SIDEBAR_PATHS.activities,
                loadComponent: () => import('../../../features/user/activities-page/activities-page.component')
                    .then(m => m.ActivitiesPageComponent),
                children: [
                    {
                        path: '',
                        redirectTo: 'watched',
                        pathMatch: 'full',
                    },
                    {
                        path: 'watched',
                        loadComponent: () => import('../../../features/user/activities-page/tabs/watched/watched.component')
                            .then(m => m.WatchedComponent),
                        title: 'Geschaute Episoden/Filme',
                    },
                    {
                        path: 'archive',
                        loadComponent: () => import('./media/archive/archive.component')
                            .then(m => m.ArchiveComponent),
                        title: 'Mein Episodenarchiv',
                    },
                    {
                        path: 'season-archive',
                        data: { archiveType: 'seasons' },
                        loadComponent: () => import('./media/archive/archive.component')
                            .then(m => m.ArchiveComponent),
                        title: 'Mein Staffelarchiv',
                    },
                    {
                        path: 'completed',
                        loadComponent: () => import('../../../features/user/activities-page/tabs/completed/completed.component')
                            .then(m => m.CompletedComponent),
                        title: 'Abgeschlossene Tracklisten',
                    },
                    {
                        path: 'started',
                        loadComponent: () => import('../../../features/user/activities-page/tabs/started/started.component')
                            .then(m => m.StartedComponent),
                        title: 'Gestartete Tracklisten',
                    }
                ],
            },
            {
                path: TMDB_SIDEBAR_PATHS.tracklists,
                canActivate: [restoreTracklistPreferences],
                loadComponent: () => import('./tracklists/components/tracklist-overview/tracklist-overview.component')
                    .then(m => m.TracklistOverviewComponent),
                title: 'Tracklisten'
            },
            {
                path: TMDB_SIDEBAR_PATHS.tagsAndGroups,
                loadComponent: () => import('./tags-and-groups/tags-and-groups.component')
                    .then(m => m.TagsAndGroupsComponent),
                children: [
                    {
                        path: '',
                        redirectTo: TRACKLIST_TAG_PATHS.base,
                        pathMatch: 'full',
                    },
                    {
                        path: TRACKLIST_TAG_PATHS.base,
                        loadComponent: () => import('../the-movie-db/tags-and-groups/tracklist-tag/components/tracklist-tag-overview/tracklist-tag-overview.component')
                            .then(m => m.TracklistTagOverviewComponent),
                        title: 'Meine Tracklist Tags',
                    },
                    {
                        path: `${TRACKLIST_TAG_PATHS.base}/${TRACKLIST_TAG_PATHS.detail}`,
                        loadChildren: () => import('../the-movie-db/tags-and-groups/tracklist-tag/components/tracklist-tag-detail/tracklist-tag-detail.routes')
                            .then(m => m.TRACKLIST_TAG_DETAIL_ROUTES),
                        title: 'Tag Details',
                    },
                    {
                        path: TRACKLIST_TAG_FILTER_PATHS.base,
                        loadComponent: () => import('../the-movie-db/tags-and-groups/tracklist-tag/components/tracklist-tag-filter/tracklist-tag-filter.component')
                            .then(m => m.TracklistTagFilterComponent),
                        title: 'Tag-Filter',
                    },
                    {
                        path: GROUPS_PATHS.base,
                        loadComponent: () => import('../the-movie-db/tags-and-groups/groups/groups/groups.component')
                            .then(m => m.GroupsComponent),
                        title: 'Gruppen',
                    }
                ]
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
