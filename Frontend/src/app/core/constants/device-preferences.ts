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

import { KEY_LOCAL_STORAGE_LAST_AUTH_TOKEN } from '../../shared/variables/local-storage-keys';

export const TRACKLIST_VIEW_PREFIX = 'glotzenheft.tracklists.view.v1.';
export const TRACKLIST_OVERVIEW_PREFIX = 'glotzenheft.tracklists.overview.v1.';
export const TAG_OVERVIEW_PREFIX = 'glotzenheft.tags.overview.v1.';
export const CONTENT_SETTINGS_PREFIX = 'glotzenheft.content.v1.';
export const APPEARANCE_KEY = 'glotzenheft.appearance.v1';
export const MOBILE_TAB_KEY = 'glotzenheft.mobileTab';
export const SEARCH_HISTORY_PREFIX = 'glotzenheft.search.history.v1.';

// The subject only namespaces local data. Authentication stays on the server.
export function accountStorageKey(prefix: string, sfw = false): string | null {
    try {
        const payload = localStorage.getItem(KEY_LOCAL_STORAGE_LAST_AUTH_TOKEN)?.split('.')[1];
        if (!payload) return null;
        const { sub } = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
        return Number.isSafeInteger(sub) && sub > 0 ? prefix + sub + (sfw ? '.sfw' : '') : null;
    } catch {
        return null;
    }
}

// Keep device preferences and account-specific local settings across sign-ins.
export function clearAccountData(): void {
    const prefixes = [CONTENT_SETTINGS_PREFIX, SEARCH_HISTORY_PREFIX, TAG_OVERVIEW_PREFIX, TRACKLIST_OVERVIEW_PREFIX, TRACKLIST_VIEW_PREFIX];
    for (const key of Object.keys(localStorage)) {
        if (key !== APPEARANCE_KEY && key !== MOBILE_TAB_KEY && !prefixes.some(prefix => key.startsWith(prefix))) {
            localStorage.removeItem(key);
        }
    }
}
