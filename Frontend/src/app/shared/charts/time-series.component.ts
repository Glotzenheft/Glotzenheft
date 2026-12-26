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

import { afterNextRender, Component, computed, input, signal } from '@angular/core';
import { NgxEchartsDirective, provideEchartsCore } from 'ngx-echarts';
import type { EChartsCoreOption } from 'echarts/core';

@Component({
    selector: 'app-time-series',
    imports: [NgxEchartsDirective],
    providers: [provideEchartsCore({echarts: () => import('./echarts-line')})],
    template: `
        @if (ready()) {
            <div echarts [options]="options()" role="img" [attr.aria-label]="label()"></div>
        }
        <details>
            <summary>Werte anzeigen</summary>
            @for (p of points(); track $index) {
                <div class="value"><span>{{ p.label }}</span><strong>{{ p.value }}</strong></div>
            }
        </details>
    `,
    styles: `
        :host { display:block; min-width:0; }
        [echarts] { height:15rem; }
        summary { cursor:pointer; font-size:.9rem; }
        .value { display:flex; justify-content:space-between; padding:.4rem; border-bottom:1px solid var(--glass-line); }
    `,
})
export class TimeSeriesComponent {
    readonly label = input.required<string>();
    readonly points = input.required<readonly {label: string; value: number}[]>();
    readonly color = input('#15b981');
    readonly ready = signal(false);
    readonly options = computed<EChartsCoreOption>(() => ({
        animation: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        animationDuration: 320,
        tooltip: {trigger: 'axis', confine: true, renderMode: 'richText'},
        grid: {left: 36, right: 15, top: 18, bottom: 40},
        xAxis: {type: 'category', data: this.points().map(p => p.label), axisLabel: {color: '#8492a6', hideOverlap: true}},
        yAxis: {type: 'value', minInterval: 1, axisLabel: {color: '#8492a6'}, splitLine: {lineStyle: {color: '#8899aa44'}}},
        series: [{name: this.label(), type: 'line', data: this.points().map(p => p.value),
            color: this.color(), areaStyle: {opacity: .13}, lineStyle: {width: 3}, showSymbol: false}],
    }));

    constructor() { afterNextRender(() => this.ready.set(true)); }
}
