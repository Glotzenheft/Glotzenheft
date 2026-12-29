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

import { Component, computed, input } from '@angular/core';
import { Tooltip } from '@openng/optimus-ui/tooltip';
import { AccountAccess } from '../core/auth/current-account.service';

const legacy: Record<string,string> = {gold:'#ffdf89', blue:'#b3dcff', green:'#95efd2', violet:'#dfc4ff'};
export function badgeColor(value: string) {
    return /^#[a-f0-9]{6}$/i.test(value) ? value : legacy[value] ?? null;
}

@Component({
    selector:'app-account-badges',
    imports:[Tooltip],
    template: `
        @let plan = access().plan;
        <span class="glass-tag tag-pill" [style.--tag-color]="color(plan.badge)" [attr.title]="plan.name">
            @if (plan.icon && plan.icon !== 'none') { <i aria-hidden="true" [class]="'pi pi-'+plan.icon"></i> }
            <span>{{plan.name}}</span>
        </span>
        @if (group(); as g) {
            <span class="glass-tag tag-pill" [style.--tag-color]="g.color" [pTooltip]="g.names"
                tooltipPosition="top" [attr.aria-label]="g.names"><span>{{g.label}}</span></span>
        }
    `,
    styles:`
        :host {display:flex;flex-wrap:wrap;gap:.22rem;min-width:0}
        .glass-tag.tag-pill {display:inline-flex;align-items:center;gap:.22rem;min-width:0;max-width:100%;box-sizing:border-box;
            font-size:.72rem;line-height:1.35;padding:.08rem var(--badge-padding,.44rem);text-shadow:none}
        span span {overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
        i {font-size:.65rem}
    `,
})
export class AccountBadgesComponent {
    readonly access = input.required<AccountAccess>();
    readonly color = badgeColor;
    readonly group = computed(() => {
        const groups = this.access().testGroups ?? [];
        if (!groups.length) return null;
        const colors = new Set(groups.map(g => badgeColor(g.badge)?.toLowerCase()));
        return {names:groups.map(g => g.name).join(', '), label:groups.length === 1 ? groups[0].name : 'Tester',
            color:colors.size === 1 ? badgeColor(groups[0].badge) : null};
    });
}
