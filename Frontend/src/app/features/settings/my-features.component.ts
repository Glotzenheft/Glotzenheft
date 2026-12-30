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

import { Component, computed, inject, input, signal, ChangeDetectorRef } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Dialog } from '@openng/optimus-ui/dialog';
import { AccountAccess } from '../../core/auth/current-account.service';
import { featurePage } from '../../core/auth/feature-routes';

@Component({
    selector:'app-my-features',
    imports:[Dialog, RouterLink],
    template:`
        <button type="button" class="action-tile" (click)="visible=true">Meine Funktionen anzeigen</button>
        <p-dialog header="Meine Funktionen" [(visible)]="visible" [modal]="true" [draggable]="false"
            [resizable]="false" appendTo="body" styleClass="glass-dialog" [style]="{width:'min(54rem,95vw)'}"
            (onHide)="reset()">
            <div class="tools glass-toolbar" role="search" aria-label="Meine Funktionen">
                <button #opener type="button" class="action-tile" aria-label="Suchen" [hidden]="searching"
                        (click)="toggleSearch(true, query)">
                    <i class="pi pi-search" aria-hidden="true"></i>
                </button>
                <input #query class="toolbar-search action-tile" type="search" aria-label="Funktion suchen"
                       placeholder="Funktion suchen" [hidden]="!searching" [value]="term()"
                       (input)="term.set(query.value)" (keydown.enter)="term.set(query.value)"
                       (keydown.escape)="$event.preventDefault(); $event.stopPropagation(); toggleSearch(false, opener)" />
                @if (searching) {
                    <button type="button" class="action-tile" aria-label="Suche schließen und leeren"
                            (click)="toggleSearch(false, opener)">
                        <i class="pi pi-times" aria-hidden="true"></i>
                    </button>
                }
                <span role="status">
                    @if (term().trim()) { {{rows().length}} von }
                    {{granted().length}} {{granted().length === 1 ? 'Funktion' : 'Funktionen'}}
                </span>
            </div>
            <table>
                <thead><tr><th>Funktion</th><th>Beschreibung</th><th>Aufrufen</th></tr></thead>
                <tbody>
                    @for (f of rows(); track f.key) {
                        <tr><th scope="row">{{f.name}}</th><td>{{f.description}}</td><td>
                            @if (f.link; as link) {
                                <a class="action-tile" [routerLink]="link"
                                    [attr.aria-label]="f.name + ' öffnen'" [title]="f.route" (click)="visible=false">
                                    <i aria-hidden="true" class="pi pi-arrow-right"></i></a>
                            }
                        </td></tr>
                    } @empty { <tr><td colspan="3">Keine passenden Funktionen.</td></tr> }
                </tbody>
            </table>
            <ng-template #footer><footer class="glass-form-footer tracklist-footer"><div class="footer-row">
                <button class="action-tile footer-primary" (click)="visible=false">Schließen</button>
            </div></footer></ng-template>
        </p-dialog>
    `,
    styles:`
        footer {width:100%}
        .footer-row {justify-content:flex-end}
        :is(button,a).action-tile {min-width:2.75rem;min-height:2.75rem;display:inline-flex;align-items:center;justify-content:center;padding:.5rem .75rem;cursor:pointer;text-decoration:none}
        .tools {display:flex;align-items:center;gap:.5rem;position:sticky;top:0;padding:.6rem .8rem;
            white-space:nowrap;font-size:.83rem;margin-bottom:.75rem;z-index:1}
        .tools [hidden] {display:none}
        .tools button {padding:0;flex:none;width:2.75rem}
        .tools input {height:2.75rem;box-sizing:border-box;color:inherit}
        .tools .action-tile:hover {background-color:var(--glass-hover)}
        .tools .action-tile:focus-visible {outline:2px solid currentColor;outline-offset:-3px}
        thead th:last-child {width:7rem;min-width:7rem;white-space:nowrap;text-align:center}
        table {width:100%;text-align:left;border-spacing:0;overflow-wrap:anywhere}
        th,td {padding:.7rem;border-bottom:1px solid var(--glass-line)}
        td:last-child {text-align:center}
        @media(max-width:38rem) {
            thead {display:none}
            .tools {flex-wrap:wrap;padding:.5rem;gap:.25rem}
            .tools input {flex-basis:0;max-width:none}
            .tools:has(input:not([hidden])) span {flex-basis:100%}
            tr {display:grid;grid-template-columns:1fr auto;align-items:center;border-bottom:1px solid var(--glass-line)}
            th,td {padding:.35rem;border:0}
            td:last-child {grid-column:2;grid-row:1/3}
        }
    `,
})
export class MyFeaturesComponent {
    readonly access = input.required<AccountAccess>();
    visible = false;
    searching = false;
    readonly term = signal('');
    private readonly router = inject(Router);
    private readonly changes = inject(ChangeDetectorRef);
    readonly granted = computed(() => Object.entries(this.access().features)
        .filter(([,f]) => f.mode === 'granted')
        .flatMap(([key,f]) => {
            const page = featurePage(key);
            return page ? [{...f, key, route:page.route, link:this.router.parseUrl(page.entry)}] : [];
        })
        .sort((a,b) => a.name.localeCompare(b.name,'de')));
    readonly rows = computed(() => {
        const needle = this.term().trim().toLowerCase();
        return this.granted().filter(f => [f.name,f.description].join(' ').toLowerCase().includes(needle));
    });

    toggleSearch(open:boolean, target:HTMLElement) {
        if (!open) this.term.set('');
        this.searching = open;
        this.changes.detectChanges();
        target.focus({preventScroll:true});
    }

    reset() {
        this.searching = false;
        this.term.set('');
    }
}
