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

import { Injectable, signal } from '@angular/core';

export interface AccountAccess {
    plan: {id:number; name:string; description:string; badge:string; icon:string};
    planId:number|null;
    startsAt:number|null;
    expiresAt:number|null;
    refreshAt:number|null;
    testGroups?: {name:string; badge:string}[];
    features:Record<string,{name:string; description?:string; mode:'granted'|'locked'|'hidden'|'disabled'|'preview'|'info'; reason?:string|null}>;
}

export interface CurrentAccount {
    readonly access?: AccountAccess;
    readonly id: number;
    readonly username: string;
    readonly roles: readonly string[];
    readonly status: 'active' | 'pending_verification' | 'suspended' | 'deactivated';
}

@Injectable({ providedIn: 'root' })
export class CurrentAccountService {
    readonly account = signal<CurrentAccount | null>(null);
}
