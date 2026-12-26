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

import { DatePipe } from '@angular/common';
import { Component, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { actions, AdminApi, Entry, Page, registrations, Snapshot, statusNames } from './admin-api';

@Component({
    selector: 'app-audit-list',
    imports: [DatePipe, RouterLink],
    template: `
        @for (item of items(); track item.id) {
            <article class="line">
                <div class="row">
                    <strong>{{title(item.action)}}</strong>
                    <span class="badge" [class.off]="item.action.endsWith('_failed')">
                        {{item.action.endsWith('_failed') ? 'Abgelehnt' : 'Erfolgreich'}}
                    </span>
                    <time class="muted end">{{item.occurredAt*1000 | date:'dd.MM.yyyy · HH:mm:ss'}}</time>
                </div>
                <div class="row">
                    {{item.actorName || (item.actor ? 'Konto #'+item.actor : 'System')}}
                    @if (item.target) {
                        <span>für</span>
                        @if (item.targetName) {
                            <a [routerLink]="['/admin/users',item.target]">{{item.targetName}} (#{{item.target}})</a>
                        } @else { Konto #{{item.target}} }
                    }
                </div>
                @if (item.reason) { <p>{{item.reason}}</p> }
                @if (item.changes.before && item.changes.after && describe(item.changes.before) !== describe(item.changes.after)) {
                    <small>{{describe(item.changes.before)}} → {{describe(item.changes.after)}}</small>
                }
            </article>
        } @empty { <p>Keine Einträge.</p> }
    `,
    styles: 'article {display:grid;gap:.4rem} a {color:inherit}',
})
export class AuditListComponent {
    readonly items = input.required<Entry[]>();
    title(value: string) { return actions[value.replace(/_failed$/, '')] ?? value; }
    describe(s: Snapshot) {
        if (s.registration) return [registrations[s.registration], s.maintenance ? 'Wartung' : 'Normalbetrieb',
            'Admin: '+s.minutes+' Min.', 'Inaktiv: '+s.idle+' Min.', 'Gerät: '+s.rememberDays+' Tage'].join(' · ');
        return [statusNames[s.status ?? ''], s.roles?.includes('ROLE_ADMIN') ? 'Admin' : 'Benutzer',
            s.until ? 'bis '+new Date(s.until*1000).toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric'}) : ''].filter(Boolean).join(' · ');
    }
}

@Component({
    imports: [AuditListComponent],
    template: `
        <section class="sheet glass-surface">
            <div class="row">
                <h2>Adminprotokoll</h2>
                <div class="pager end">
                    <button class="action-tile square" aria-label="Zurück" [disabled]="page() === 1" (click)="page.set(page()-1)"><i class="pi pi-angle-left"></i></button>
                    Seite {{page()}}
                    <button class="action-tile square" aria-label="Weiter" [disabled]="!data.hasValue() || data.value().total <= page()*25" (click)="page.set(page()+1)"><i class="pi pi-angle-right"></i></button>
                </div>
            </div>
            @if (data.hasValue()) { <app-audit-list [items]="data.value().items" /> }
            @else if (data.error()) { <button class="action-tile" (click)="data.reload()">Erneut laden</button> }
            @else { <p>Protokoll wird geladen …</p> }
        </section>
    `,
})
export class AuditComponent {
    readonly page = signal(1);
    readonly data = inject(AdminApi).read<Page<Entry>>(() => 'audit?page='+this.page());
}
