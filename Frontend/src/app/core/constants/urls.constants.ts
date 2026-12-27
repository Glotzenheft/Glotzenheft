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

import {
    ROOT_PATHS,
    TMDB_SIDEBAR_PATHS,
    ACTIVITY_PATHS,
    LEGAL_PATHS,
    AUTHENTICATION_PATHS,
    BACKUP_PATHS,
    MEDIA_PATHS,
    MEDIA_DETAILS_PATHS,
    TRACKLIST_TAG_PATHS,
    TMDB_IMAGE_PATHS,
} from "./paths.constants";

export const ROOT_URLS = {
    home: `${ROOT_PATHS.home}`,
} as const;

export const LEGAL_URLS = {
    imprint: `${LEGAL_PATHS.imprint}`,
    privacy: `${LEGAL_PATHS.privacy}`,
    terms: `${LEGAL_PATHS.terms}`,
    about: `${LEGAL_PATHS.about}`,
} as const;

export const TMDB_SIDEBAR_URLS = {
    dashboard: `${TMDB_SIDEBAR_PATHS.base}/${TMDB_SIDEBAR_PATHS.dashboard}`,
    analytics: `${TMDB_SIDEBAR_PATHS.base}/${TMDB_SIDEBAR_PATHS.analytics}`,
    activities: `${TMDB_SIDEBAR_PATHS.base}/${TMDB_SIDEBAR_PATHS.activities}`,
    tracklists: `${TMDB_SIDEBAR_PATHS.base}/${TMDB_SIDEBAR_PATHS.tracklists}`,
    tagsAndGroups: `${TMDB_SIDEBAR_PATHS.base}/${TMDB_SIDEBAR_PATHS.tagsAndGroups}`,
    calendar: `${TMDB_SIDEBAR_PATHS.base}/${TMDB_SIDEBAR_PATHS.calendar}`,
    customMedia: `${TMDB_SIDEBAR_PATHS.base}/${TMDB_SIDEBAR_PATHS.customMedia}`,
} as const;

export const ACTIVITY_URLS = {
    watched: `${ACTIVITY_PATHS.base}/${ACTIVITY_PATHS.watched}`,
    tracklists: `${ACTIVITY_PATHS.base}/${ACTIVITY_PATHS.tracklists}`,
    archive: `${ACTIVITY_PATHS.base}/${ACTIVITY_PATHS.archive}`,
    seasonArchive: `${ACTIVITY_PATHS.base}/${ACTIVITY_PATHS.seasonArchive}`,
} as const;

export const AUTHENTICATION_URLS = {
    forgot: `${AUTHENTICATION_PATHS.base}/${AUTHENTICATION_PATHS.forgot}`,
    recover: `${AUTHENTICATION_PATHS.base}/${AUTHENTICATION_PATHS.recover}`,
    logIn: `${AUTHENTICATION_PATHS.base}/${AUTHENTICATION_PATHS.logIn}`,
    register: `${AUTHENTICATION_PATHS.base}/${AUTHENTICATION_PATHS.register}`,
    resetPassword: `${AUTHENTICATION_PATHS.base}/${AUTHENTICATION_PATHS.resetPassword}`,
    deleteAccount: `${AUTHENTICATION_PATHS.base}/${AUTHENTICATION_PATHS.deleteAccount}`,
} as const;

export const SIDEBAR_OPTION_URLS = {
    settings: 'settings',
    resetPassword: `${AUTHENTICATION_PATHS.base}/${AUTHENTICATION_PATHS.resetPassword}`,
    deleteAccount: `${AUTHENTICATION_PATHS.base}/${AUTHENTICATION_PATHS.deleteAccount}`,
    dataBackup: `${BACKUP_PATHS.base}`,
} as const;

export const SIDEBAR_GUEST_OPTION_URLS = {
    logIn: `${AUTHENTICATION_PATHS.base}/${AUTHENTICATION_PATHS.logIn}`,
    register: `${AUTHENTICATION_PATHS.base}/${AUTHENTICATION_PATHS.register}`,
} as const;

export const MEDIA_SEARCH_URL = `${MEDIA_PATHS.base}/${MEDIA_PATHS.multiSearch}`;

// Legacy media pages remain available for direct navigation.
export const MEDIA_URLS = {
    baseUrl: `${MEDIA_PATHS.base}`,
    movieUrl: `${MEDIA_PATHS.base}/${MEDIA_PATHS.movie}`,
    tvUrl: `${MEDIA_PATHS.base}/${MEDIA_PATHS.tv}`,
} as const;

export const MEDIA_DETAILS_URLS = {
    baseUrl: `${TMDB_SIDEBAR_PATHS.base}/${MEDIA_DETAILS_PATHS.base}`,
    movieUrl: `${TMDB_SIDEBAR_PATHS.base}/${MEDIA_DETAILS_PATHS.base}/${MEDIA_DETAILS_PATHS.movie}`,
    tvUrl: `${TMDB_SIDEBAR_PATHS.base}/${MEDIA_DETAILS_PATHS.base}/${MEDIA_DETAILS_PATHS.tv}`,
    detail: (mediaType: string, mediaId: number | string) =>
        `${TMDB_SIDEBAR_PATHS.base}/${MEDIA_DETAILS_PATHS.base}/${mediaType}/${mediaId}`,
} as const;

export const EXTERNAL_URLS = {
    gitHubRepo: 'https://github.com/Glotzenheft/Glotzenheft/',
} as const;

export const TRACKLIST_TAG_URLS = {
    overview: `${TMDB_SIDEBAR_PATHS.base}/${TMDB_SIDEBAR_PATHS.tagsAndGroups}/${TRACKLIST_TAG_PATHS.base}`,
    detail: (tagId: number | string) =>
        `${TMDB_SIDEBAR_PATHS.base}/${TMDB_SIDEBAR_PATHS.tagsAndGroups}/${TRACKLIST_TAG_PATHS.base}/${tagId}`,
    detailTracklist: (tagId: number | string) =>
        `${TMDB_SIDEBAR_PATHS.base}/${TMDB_SIDEBAR_PATHS.tagsAndGroups}/${TRACKLIST_TAG_PATHS.base}/${tagId}/${TRACKLIST_TAG_PATHS.tracklists}`,
} as const;

export const TMDB_IMAGE_URLS = {
    baseUrl: TMDB_IMAGE_PATHS.base,
    originalPosterUrl: `${TMDB_IMAGE_PATHS.base}${TMDB_IMAGE_PATHS.original}`,
    w185PosterUrl: `${TMDB_IMAGE_PATHS.base}${TMDB_IMAGE_PATHS.w185Poster}`,
    w342PosterUrl: `${TMDB_IMAGE_PATHS.base}${TMDB_IMAGE_PATHS.w342Poster}`,
    w500PosterUrl: `${TMDB_IMAGE_PATHS.base}${TMDB_IMAGE_PATHS.w500Poster}`,
    w780PosterUrl: `${TMDB_IMAGE_PATHS.base}${TMDB_IMAGE_PATHS.w780Poster}`,
} as const;
