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

export const ROOT_PATHS = {
    home: '',
} as const;

export const LEGAL_PATHS = {
    imprint: 'imprint',
    privacy: 'privacy',
    terms: 'terms',
    about: 'about'
} as const;

export const TMDB_SIDEBAR_PATHS = {
    base: 'tmdb',
    dashboard: 'dashboard',
    analytics: 'analytics',
    activities: 'activities',
    tracklists: 'tracklists',
    tagsAndGroups: 'tags-and-groups',
    calendar: 'calendar',
    customMedia: 'custom-media',
} as const;

export const ACTIVITY_PATHS = {
    base: 'activities',
    watched: 'watched',
    tracklists: 'tracklists',
    archive: 'archive',
    seasonArchive: 'season-archive',
} as const;

export const AUTHENTICATION_PATHS = {
    base: 'auth',
    logIn: 'login',
    forgot: 'forgot-password',
    recover: 'recover',
    register: 'register',
    resetPassword: 'reset-password',
    deleteAccount: 'delete-account',
} as const;

export const MEDIA_PATHS = {
    base: 'media',
    multiSearch: 'multi-search',
    movie: 'movie',
    tv: 'tv',
} as const;

export const BACKUP_PATHS = {
    base: 'backup',
} as const;

export const TRACKLIST_TAG_PATHS = {
    base: 'tags',
    detail: ':tagId',
    activities: 'activities',
    tracklists: 'tracklists',
    analytics: 'analytics',
} as const;

export const TRACKLIST_TAG_FILTER_PATHS = {
    base: 'tag-filter',
} as const;

export const GROUPS_PATHS = {
    base: 'groups'
} as const;

export const TMDB_IMAGE_PATHS = {
    base: 'https://image.tmdb.org/t/p/',
    original: 'original',
    w185Poster: 'w185',
    w342Poster: 'w342',
    w500Poster: 'w500',
    w780Poster: 'w780'
}

export const MEDIA_DETAILS_PATHS = {
    base: 'media',
    movie: 'movie',
    tv: 'tv',
    mediaType: ':mediaType',
    mediaId: ':mediaId',
    tracklists: 'tracklists',
    analytics: 'analytics',
    recommendations: 'recommendations',
    persons: 'persons',
    activities: 'activities',
}
