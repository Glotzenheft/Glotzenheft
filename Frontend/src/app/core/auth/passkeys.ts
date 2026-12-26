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

export interface PasskeyOptions<T> { token: string; options: T }

export function passkeysSupported(): boolean {
    return typeof PublicKeyCredential !== 'undefined' && !!navigator.credentials &&
        typeof PublicKeyCredential.parseCreationOptionsFromJSON === 'function' &&
        typeof PublicKeyCredential.parseRequestOptionsFromJSON === 'function' &&
        typeof PublicKeyCredential.prototype.toJSON === 'function';
}

export function passkeyProof(token: string, credential: Credential | null) {
    if (!credential || credential.type !== 'public-key') throw new DOMException('Cancelled', 'AbortError');
    return { token, credential: JSON.stringify(credential) };
}
