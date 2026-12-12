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

import { MEDIA_PATHS } from '../../core/constants/paths.constants';
import { MEDIA_SEARCH_URL } from '../../core/constants/urls.constants';
import { RoutesListItem, VisibleRoute } from '../interfaces/route-list-item';

export const ROUTES_LIST: RoutesListItem[] = [
    {
        // 0
        description: 'Impressum',
        fullUrl: 'imprint',
        shortUrl: 'imprint',
        showInLinkList: true,
        showInSidebar: false,
    },
    {
        // 1
        description: 'Über uns',
        fullUrl: 'about',
        shortUrl: 'about',
        showInLinkList: true,
        showInSidebar: false,
    },
    {
        // 2
        description: 'Datenschutzerklärung',
        fullUrl: 'privacy-policy',
        shortUrl: 'privacy-policy',
        showInLinkList: true,
        showInSidebar: false,
    },
    {
        // 3
        description: 'Details',
        fullUrl: 'media/BLOCKED',
        shortUrl: 'season/:id',
        showInLinkList: false,
        showInSidebar: false,
    },
    {
        // 4
        description: 'Mediensuche',
        fullUrl: MEDIA_SEARCH_URL,
        shortUrl: MEDIA_PATHS.multiSearch,
        showInLinkList: false,
        showInSidebar: false,
    },
    {
        // 5
        description: 'Filmübersicht',
        fullUrl: 'media/movie', // /:id
        shortUrl: 'movie', // /:id,
        showInLinkList: false,
        showInSidebar: false,
    },
    {
        // 6
        description: 'Serienübersicht',
        fullUrl: 'media/tv', // /:id,
        shortUrl: 'tv', // /:id
        showInLinkList: false,
        showInSidebar: false,
    },
    {
        // 7
        description: 'Details',
        fullUrl: 'media', // /:id
        shortUrl: '', // /:id
        showInLinkList: false,
        showInSidebar: false,
    },
    {
        // 8
        description: 'Dashboard',
        fullUrl: 'user/dashboard',
        shortUrl: 'dashboard',
        showInLinkList: false,
        showInSidebar: true,
    },
    {
        // 9
        description: 'Passwort zurücksetzen',
        fullUrl: 'reset-password',
        shortUrl: 'reset-password',
        showInLinkList: false,
        showInSidebar: false,
    },
    {
        // 10
        description: 'Login',
        fullUrl: 'login',
        shortUrl: 'login',
        showInLinkList: false,
        showInSidebar: false,
    },
    {
        // 11
        description: 'Registrieren',
        fullUrl: 'register',
        shortUrl: 'register',
        showInLinkList: false,
        showInSidebar: false,
    },
    {
        // 12
        description: 'Tracklisten',
        fullUrl: 'user/tracklists',
        shortUrl: 'tracklists',
        showInLinkList: false,
        showInSidebar: true,
    },
    {
        // 13
        description: 'Account löschen',
        fullUrl: 'user/delete-user',
        shortUrl: 'delete-user',
        showInLinkList: false,
        showInSidebar: false,
    },
    {
        // 14
        description: 'Aktivitäten',
        fullUrl: 'user/activities',
        shortUrl: 'activities',
        showInLinkList: false,
        showInSidebar: true,
    },
    {
        // 15
        description: 'Nutzungsbedingungen',
        fullUrl: 'terms-of-use',
        shortUrl: 'terms-of-use',
        showInLinkList: true,
        showInSidebar: false,
    },
    {
        // 16
        description: 'Meine Backups',
        fullUrl: 'user/backup',
        shortUrl: 'backup',
        showInLinkList: false,
        showInSidebar: false,
    },
    {
        // 17
        description: 'Analyse',
        fullUrl: 'user/analytics',
        shortUrl: 'analytics',
        showInLinkList: false,
        showInSidebar: true,
    },
];

export const getVisibleRoutes = (): VisibleRoute[] => {
    return ROUTES_LIST.filter(
        (route: RoutesListItem) => route.showInLinkList,
    ).map((route: RoutesListItem) => ({
        description: route.description,
        fullUrl: route.fullUrl,
        shortUrl: route.shortUrl,
    }));
};

export const getVisibleRoutesForUser = (): VisibleRoute[] => {
    return ROUTES_LIST.filter((route: RoutesListItem) => {
        return (
            route.fullUrl.startsWith('user')
            && route.showInSidebar
            && !route.fullUrl.includes('delete')
        );
    }).map((route: RoutesListItem) => ({
        description: route.description,
        fullUrl: route.fullUrl,
        shortUrl: route.shortUrl,
    }));
};
