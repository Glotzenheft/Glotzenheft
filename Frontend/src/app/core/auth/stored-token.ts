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

export function storedToken(): string | null {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY_LOCAL_STORAGE_LAST_AUTH_TOKEN)?.trim() || null;
}

// Local UI hint only. The guard checks the token with the API.
export const isUserLoggedIn = (): boolean => !!storedToken();
