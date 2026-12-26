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

export type LoginCredentials = { challenge: string; code: string } | { token: string; credential: string; remember: boolean } | {
    remember: boolean;
    username: string;
    password: string;
};

export interface RegisterCredentials {
    email?: string;
    username: string;
    password: string;
    terms_accepted: boolean;
}

export type RegistrationResponse = { challenge: string } | { created: true };

export type RegistrationConfirmation = { challenge: string } & ({ code: string } | { resend: true });

export type LoginAndMessageResponse = { challenge: string } | {
    message: string;
    id: number;
    username: string;
};

export interface ResetPasswordCredentials {
    new_password: string;
}
