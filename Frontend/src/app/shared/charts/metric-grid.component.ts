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

import { Component, input } from '@angular/core';

export interface Metric {
    label: string;
    value: number | string;
    icon: string;
    hint?: string;
}

@Component({
    selector: 'app-metric-grid',
    template: `
        @for (item of items(); track item.label) {
            <article class="glass-surface">
                <span><i aria-hidden="true" [class]="'pi pi-' + item.icon"></i>{{ item.label }}</span>
                <strong>{{ format(item.value) }}</strong>
                @if (item.hint) { <small>{{item.hint}}</small> }
            </article>
        }
    `,
    styles: `
        :host { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,10rem),1fr)); gap:.75rem; }
        article { display:grid; align-content:start; gap:.5rem; padding:1rem; min-width:0; }
        span { display:flex; gap:.5rem; align-items:center; font-size:.9rem; }
        strong { font-variant-numeric:tabular-nums; font-size:1.8rem; overflow-wrap:anywhere; }
        small { opacity:.8; }
    `,
})
export class MetricGridComponent {
    readonly items = input.required<readonly Metric[]>();
    private readonly numbers = new Intl.NumberFormat('de-DE');
    format(value: Metric['value']) { return typeof value === 'number' ? this.numbers.format(value) : value; }
}
