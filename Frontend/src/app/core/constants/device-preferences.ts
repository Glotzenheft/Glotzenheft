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

export const MOBILE_TAB_KEY = 'glotzenheft.mobileTab';
export const SEARCH_HISTORY_PREFIX = 'glotzenheft.search.history.v1.';

// Keep device preferences and account-specific local histories across sign-ins.
export function clearAccountData(): void {
    for (const key of Object.keys(localStorage)) {
        if (key !== MOBILE_TAB_KEY && !key.startsWith(SEARCH_HISTORY_PREFIX)) {
            localStorage.removeItem(key);
        }
    }
}
