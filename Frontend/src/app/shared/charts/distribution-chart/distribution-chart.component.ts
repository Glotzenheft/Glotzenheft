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

import {
    afterNextRender,
    Component,
    computed,
    input,
    output,
    signal,
} from '@angular/core';
import type { PieSeriesOption } from 'echarts/charts';
import { NgxEchartsDirective, provideEchartsCore } from 'ngx-echarts';

export interface DistributionEntry {
    key: string;
    name: string;
    value: number;
    color: string;
}

@Component({
    selector: 'app-distribution-chart',
    imports: [NgxEchartsDirective],
    providers: [provideEchartsCore({ echarts: () => import('./echarts-pie') })],
    templateUrl: './distribution-chart.component.html',
    styleUrl: './distribution-chart.component.css',
})
export class DistributionChartComponent {
    readonly entries = input.required<DistributionEntry[]>();
    readonly value = input.required<string>();
    readonly label = input.required<string>();
    readonly emptyText = input.required<string>();
    readonly pressedKeys = input<string[]>([]);
    readonly entryClick = output<{ key: string; source: 'legend' | 'segment' }>();
    readonly ready = signal(false);
    readonly active = signal<DistributionEntry | null>(null);
    readonly total = computed(() =>
        this.entries().reduce((sum, item) => sum + item.value, 0),
    );
    readonly selected = computed(() => {
        const entry = this.active();
        return entry && this.entries().includes(entry) ? entry : null;
    });
    activate(item: DistributionEntry, source: 'legend' | 'segment'): void {
        this.active.set(item);
        this.entryClick.emit({ key: item.key, source });
    }

    readonly percent = new Intl.NumberFormat('de-DE', {
        style: 'percent',
        maximumFractionDigits: 1,
    });
    readonly options = computed(() => {
        const keys = this.pressedKeys();
        const hasSelection = this.entries().some(entry => keys.includes(entry.key));
        const series: PieSeriesOption = {
            type: 'pie',
            radius: ['69%', '92%'],
            label: { show: false },
            emphasis: { scaleSize: 4 },
            padAngle: this.entries().length > 1 ? 1 : 0,
            itemStyle: { borderRadius: 4 },
            data: this.entries().map(({ key, name, value, color }) => ({
                name,
                value,
                itemStyle: {
                    color,
                    opacity: hasSelection && !keys.includes(key) ? 0.42 : 1,
                },
            })),
        };
        return {
            animationDuration: 380,
            animationDurationUpdate: 250,
            animation: !window.matchMedia('(prefers-reduced-motion: reduce)')
                .matches,
            series: [series],
        };
    });

    constructor() {
        afterNextRender(() => this.ready.set(true));
    }
}
