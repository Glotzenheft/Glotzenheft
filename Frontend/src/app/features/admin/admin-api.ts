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

import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { firstValueFrom, tap } from 'rxjs';
import type { SiteInfo } from '../../core/settings/site.service';
import { PasskeyOptions, passkeyProof } from '../../core/auth/passkeys';

export interface PlanSummary {id:number; name:string; count:number}
export interface Account {
    plan: string;
    id: number; username: string; status: string; admin: boolean; mfa: boolean; verified: boolean;
    passkeys: number; createdAt: string | null; lastLogin: string | null; suspendedUntil: number | null;
}
export function accountDate(value: string | null): string | null {
    return value && !value.startsWith('0000-00-00') ? value : null;
}
export interface Entry {
    id: number; actor: number | null; actorName: string | null; target: number | null; targetName: string | null;
    action: string; reason: string; occurredAt: number; changes: {before?: Snapshot; after?: Snapshot; added?: string[]; removed?: string[]};
}
export interface Snapshot {
    name?: string; archived?: boolean; fallback?: boolean; badge?: string; icon?: string; description?: string;
    status?: string; roles?: string[]; until?: number; registration?: string; maintenance?: boolean; minutes?: number;
    idle?: number; rememberDays?: number;
}
export interface Page<T> {items: T[]; total: number}
export interface Detail {
    user: Account; history: Entry[]; events: {type: string; occurredAt: number}[];
    devices: {id: string; label: string; lastActive: number; createdAt: number}[];
}
export interface Overview {
    plans?: PlanSummary[];
    failures: {id:number; userId:number; username:string; occurredAt:number; failure:string | null; channel:string | null}[];
    counts: Record<string, number>; series: Record<string, number>; recent: Entry[]; rights: string[];
}
export interface Config {
    settings: SiteInfo & {minutes: number; idle: number; invited: string; revision: number};
    environment: string; mail: string;
}
export const statusNames: Record<string,string> = {
    active: 'Aktiv', suspended: 'Gesperrt', deactivated: 'Deaktiviert', pending_verification: 'Ausstehend',
};
export const registrations: Record<string,string> = {
    open: 'Offen', verified: 'E-Mail bei der Registrierung erforderlich', invite: 'Nur per Einladung', closed: 'Geschlossen',
};
export const actions: Record<string,string> = {
    promote: 'Adminrechte vergeben', demote: 'Adminrechte entziehen', activate: 'Reaktivieren', suspend: 'Sperren',
    deactivate: 'Deaktivieren', revoke: 'Alle Sitzungen beenden', device: 'Sitzung beenden', reset: 'Passwort-Reset anfordern',
    unlock: 'Adminbereich freigeben', renew: 'Admin-Timer zurücksetzen', lock: 'Adminbereich sperren', bootstrap: 'Ersten Admin ernennen',
    'access.plan':'Tarif bearbeiten', 'access.group':'Testgruppe bearbeiten', 'access.rule':'Freigaberegel ändern',
    'access.grant':'Kontotarif ändern', 'access.membership':'Testgruppen zuweisen', 'access.exception':'Einzelfreigabe ändern',
    policy: 'Systemeinstellungen ändern', expired: 'Sperre abgelaufen',
};

@Injectable()
export class AdminApi {
    private readonly http = inject(HttpClient);
    readonly until = signal(0);
    private readonly prefix = '/api/admin/';

    read<T>(path: () => string) {
        return rxResource({
            params: path,
            stream: ({params}) => this.http.get<T>(this.prefix + params, {transferCache: false, timeout: 12000}).pipe(
                tap({error: e => { if ([401,403].includes(e.status)) this.until.set(0); }})),
        });
    }

    access() {
        return firstValueFrom(this.http.get<{until: number}>(this.prefix + 'access', {transferCache: false, timeout: 8000}));
    }

    post<T = void>(path: string, body: unknown) {
        return firstValueFrom(this.http.post<T>(this.prefix + path, body, {timeout: 15000}));
    }

    async passkey(path: 'options' | 'renew/options' | 'features/options' | 'system/options' | `users/${number}/actions/options`, body: unknown = {}) {
        const options = await this.post<PasskeyOptions<PublicKeyCredentialRequestOptionsJSON>>(path, body);
        return passkeyProof(options.token, await navigator.credentials.get({
            publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(options.options),
        }));
    }

    message(error: unknown): string {
        if (error instanceof DOMException) return 'Passkey-Bestätigung abgebrochen oder fehlgeschlagen.';
        if (error instanceof HttpErrorResponse) {
            switch (error.status) {
                case 403: return 'Freigabe verweigert. Verwende einen neuen Nachweis oder prüfe dein Passwort.';
                case 409: return 'Die Änderung ist nicht mehr möglich. Lade die Daten neu und prüfe die Voraussetzungen.';
                case 422: return 'Bitte prüfe alle Eingaben.';
                case 429: return 'Zu viele Versuche. Bitte warte einen Moment.';
            }
        }
        return 'Die Anfrage ist fehlgeschlagen. Bitte versuche es erneut.';
    }
}
