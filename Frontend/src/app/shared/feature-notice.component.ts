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

import { Component, inject, input } from '@angular/core';
import { FeatureAccess, FeatureKey } from '../core/auth/feature-access';

@Component({
    selector:'app-feature-notice',
    template: `
        @if (access.decision(feature()); as item) {
            @if (item.mode!=='granted' && item.mode!=='hidden') {
                <section class="glass-surface">
                    @if (item.mode==='preview') {
                        <div class="sample" aria-hidden="true">
                            @for (height of [40,75,60,30,85,58,98,45,75]; track $index) {
                                <span [style.height.%]="height"></span>
                            }
                        </div>
                    }
                    <div class="notice">
                        <strong><i class="pi pi-lock" aria-hidden="true"></i> {{item.name}}</strong>
                        @if (item.description) { <small>{{item.description}}</small> }
                        @if (item.mode==='disabled') { <span>Zurzeit nicht verfügbar</span> }
                        @else { <span>In deinem Tarif nicht enthalten.</span> }
                        @if (item.mode==='preview') { <small>Vorschau mit Beispieldaten</small> }
                        @if (item.mode==='info') { <span>Deine Freigaben findest du unter Einstellungen → Mein Konto.</span> }
                    </div>
                </section>
            }
        }
    `,
    styles: `
        section { margin:1rem auto; max-width:42rem; position:relative; overflow:hidden; padding:1.5rem; }
        .sample { display:flex; gap:3%; align-items:end; position:absolute; inset:0; filter:blur(6px); opacity:.2; }
        .sample span { flex:1; background:currentColor; }
        .notice { position:relative; display:grid; gap:.4rem; text-align:center; }
    `,
})
export class FeatureNoticeComponent {
    readonly feature = input.required<FeatureKey>();
    readonly access = inject(FeatureAccess);
}
