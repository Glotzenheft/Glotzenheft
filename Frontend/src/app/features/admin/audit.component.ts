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
                @if (item.action === 'access.plan' && item.changes.after; as plan) {
                    @let before = item.changes.before;
                    <strong>{{before?.name && before?.name !== plan.name ? before?.name + ' → ' : ''}}{{plan.name}}</strong>
                    @if (item.changes.added?.length) {
                        <small>Hinzugefügt: {{item.changes.added?.join(', ')}}</small>
                    }
                    @if (item.changes.removed?.length) {
                        <small>Entfernt: {{item.changes.removed?.join(', ')}}</small>
                    }
                    @if (before?.name && before; as original) {
                        @if (original.fallback !== plan.fallback) { <small>{{plan.fallback ? 'Als Standardtarif festgelegt' : 'Standardtarif aufgehoben'}}</small> }
                        @if (original.archived !== plan.archived) { <small>{{plan.archived ? 'Archiviert' : 'Wieder aktiviert'}}</small> }
                        @if (original.description !== plan.description) { <small>Beschreibung geändert</small> }
                        @if (original.icon !== plan.icon || original.badge !== plan.badge) { <small>Kennzeichnung geändert</small> }
                    }
                } @else if (item.changes.before && item.changes.after && describe(item.changes.before) !== describe(item.changes.after)) {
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
    private accessSummary(snapshot: Snapshot) {
        const labels:Record<string,string> = {
            id:'ID', name:'Name', description:'Beschreibung', archived:'Archiviert', fallback:'Standardtarif',
            previousDefault:'Bisheriger Standardtarif', badge:'Farbe', icon:'Symbol', features:'Funktionen',
            groups:'Testgruppen', requiresPlan:'Tarif erforderlich', state:'Status', mode:'Darstellung',
            key:'Funktion', planId:'Tarif', startsAt:'Beginn', expiresAt:'Ende', exceptions:'Einzelfreigaben',
        };
        const values:Record<string,string> = {
            released:'Freigegeben', disabled:'Deaktiviert', internal:'Intern', beta:'Beta', regular:'Regulär',
            hidden:'Ausgeblendet', locked:'Sperrhinweis', preview:'Vorschau', info:'Information',
            gold:'Gold', blue:'Blau', green:'Grün', violet:'Violett', none:'Keine',
            heart:'Herz',star:'Stern',sparkles:'Funkeln',bolt:'Blitz',
        };
        const date = (seconds:number) => new Date(seconds*1000).toLocaleString('de-DE',{
            day:'2-digit', month:'2-digit', year:'numeric',hour:'2-digit',minute:'2-digit',
        });
        return Object.entries(snapshot).filter(([key]) => labels[key]).map(([key,value]) => {
            let text = String(value ?? '–');
            if (key==='exceptions') {
                text = Object.entries(value as Record<string,{kind:string;until:number|null}>).map(([feature,grant]) =>
                    feature+' ('+values[grant.kind]+(grant.until ? ' bis '+date(grant.until) : '')+')').join(', ');
            } else if (typeof value==='boolean') text = value ? 'Ja' : 'Nein';
            else if (Array.isArray(value)) text = value.join(', ');
            else if (key==='startsAt' || key==='expiresAt') text = value ? date(value) : '–';
            else if (key==='planId' && !value) text = 'Standardtarif';
            else if (['badge','icon','state','mode'].includes(key)) text = values[text] ?? text;
            return labels[key]+': '+(text || '–');
        }).join(' · ') || 'Neu';
    }

    describe(s: Snapshot) {
        if (!s.registration && !s.status && !s.roles) return this.accessSummary(s);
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
