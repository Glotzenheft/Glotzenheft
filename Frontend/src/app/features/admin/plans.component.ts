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

import { Component, computed, inject, input, output, signal } from '@angular/core';
import { AdminSearchComponent } from './admin-search.component';
import { DatePipe } from '@angular/common';
import { Tooltip } from '@openng/optimus-ui/tooltip';
import { featurePage } from '../../core/auth/feature-routes';
import { badgeColor } from '../../shared/account-badges.component';
import { TagColorComponent } from '../the-movie-db/tags/tracklist-tag/components/tag-color.component';
import { FormControl, FormsModule, Validators } from '@angular/forms';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { SelectModule } from '@openng/optimus-ui/select';
import { ToggleSwitchModule } from '@openng/optimus-ui/toggleswitch';
import { AccountAccess } from '../../core/auth/current-account.service';
import { passkeysSupported } from '../../core/auth/passkeys';
import { AccountUsernameDirective } from '../../core/auth/account-username.directive';
import { SiteService } from '../../core/settings/site.service';
import { AdminApi, PlanSummary, actions } from './admin-api';

interface Plan extends PlanSummary {
    features:string[]; fallback:boolean; archived:boolean; description:string; icon:string; badge:string;
}
interface Rule {
    key:string; name:string; category:string; description:string; state:string; mode:string;
    groups:number[]; requires:string[]; requiresPlan:boolean; configured:boolean;
}
interface Group {id:number; name:string; badge:string}
interface Catalog {
    revision:number; fallbackCount:number; plans:Plan[]; features:Rule[]; groups:Group[];
    account: (AccountAccess & {plan:Plan; groups:number[]; exceptions:Record<string,{kind:string;until:number|null}>}) | null;
}

const options = (values:Record<string,string>) => Object.entries(values).map(([value,label]) => ({value,label}));
const states:Record<string,string> = {disabled:'Deaktiviert',internal:'Intern',beta:'Beta',released:'Freigegeben'};

function draft(action:string) {
    return {action, id:null as number|null, name:'', description:'', badge:'none', icon:'none', fallback:false,
        archived:false, features:[] as string[], groups:[] as number[], key:'', state:'disabled', mode:'locked',
        requiresPlan:true, duration:'month', extend:false, date:'', kind:'none', reason:'', password:''};
}

@Component({
    selector:'app-plans',
    imports:[AdminSearchComponent, TagColorComponent, Tooltip, AccountUsernameDirective, FormsModule, DatePipe, DialogModule, SelectModule, ToggleSwitchModule, InputTextModule],
    templateUrl:'./plans.component.html',
    styles: `
        :host {display:block;min-width:0}
        .route {display:block;overflow-wrap:anywhere;font-weight:400;opacity:.8;margin-top:.18rem}
        .feature {min-width:0;cursor:help}
        .matrix {overflow:auto;max-height:60dvh}
        table {width:100%;border-spacing:0;text-align:left}
        th,td {padding:.7rem;border-bottom:1px solid var(--glass-line);min-width:8rem}
        th:first-child {min-width:12rem}
        td,th:not(:first-child) {text-align:center}
        .dialog-heading {display:flex;gap:.65rem;flex:1;min-width:0;align-items:center;
            justify-content:space-between;margin-right:.5rem;flex-wrap:wrap}
        .dialog-heading app-admin-search {margin-left:auto;max-width:100%}
        .account-feature {display:flex;align-items:center;gap:.75rem;min-width:0}
        .account-feature .route {margin:0;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .account-feature > :not(.route) {flex:none}
        .access-badge {margin-left:auto;border-radius:2rem;padding:.38rem .8rem;font-size:.88rem;
            --tone:var(--action-primary);background:color-mix(in srgb,var(--tone) 17%,transparent);
            border:1px solid color-mix(in srgb,var(--tone) 48%,transparent)}
        .access-badge.denied {--tone:var(--action-danger)}
        @container (max-width:60rem) {
            .account-feature {flex-wrap:wrap}
            .account-feature > :not(.route) {max-width:100%}
            .account-feature .route {white-space:normal}
        }
        .plan-list {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(18rem,100%),1fr));gap:1rem}
    `,
})
export class PlansComponent {
    readonly target = input<number>();
    readonly saved = output<void>();
    private readonly api = inject(AdminApi);
    private readonly site = inject(SiteService);
    readonly data = this.api.read<Catalog>(() => 'features'+(this.target() ? '?target='+this.target() : ''));
    readonly actions = actions;
    readonly states = states;
    readonly stateOptions = options(states);
    readonly modes = options({hidden:'Ausblenden',disabled:'Deaktiviert',locked:'Sperrhinweis',preview:'Vorschau mit Musterdaten',info:'Information'});
    readonly page = featurePage;
    readonly color = new FormControl<string|null>(null, Validators.pattern(/^#?[a-fA-F0-9]{6}$/));
    readonly icons = options({none:'Kein Symbol',star:'Stern',bolt:'Blitz',heart:'Herz',sparkles:'Funkeln'});
    readonly durations = options({month:'Ein Monat',year:'Ein Jahr',custom:'Bis einschließlich …',unlimited:'Unbefristet'});
    readonly kinds = options({none:'Keine',regular:'Reguläre Einzelfreigabe',internal:'Intern',beta:'Betatest'});
    readonly names:Record<string,string> = Object.fromEntries(this.kinds.map(k => [k.value,k.label]));
    readonly term = signal('');
    readonly editTerm = signal('');
    readonly categories = computed(() => this.grouped(this.term(), true));
    readonly editCategories = computed(() => this.grouped(this.editTerm()));
    readonly rules = computed(() => new Map(this.data.value()?.features.map(f => [f.key, f])));

    private relevance(rule: Rule, term: string): number {
        const name = rule.name.toLowerCase();
        const category = rule.category.toLowerCase();
        if (name === term) return 0;
        if (category.startsWith(term)) return name.startsWith(term) ? 1 : 2;
        if (name.startsWith(term)) return 3;
        if (name.includes(term) || category.includes(term)) return 4;
        return 5;
    }

    private grouped(filter: string, prioritize = false) {
        filter = filter.trim().toLowerCase();
        const all = this.data.hasValue() ? this.data.value().features : [];
        const groups = new Map<string,Rule[]>();
        for (const f of all) {
            if (![f.category,f.name,f.key,f.description,featurePage(f.key)?.route].join(' ').toLowerCase().includes(filter)) continue;
            if (!groups.has(f.category)) groups.set(f.category,[]);
            groups.get(f.category)!.push(f);
        }
        const categories = Array.from(groups);
        if (prioritize && filter) {
            // Stable ties retain the catalog order within each category.
            const compare = (a: Rule, b: Rule) => this.relevance(a, filter) - this.relevance(b, filter);
            for (const [, rules] of categories) rules.sort(compare);
            categories.sort((a, b) => compare(a[1][0], b[1][0]));
        }
        return categories;
    }
    readonly available = computed(() => this.data.hasValue() ? this.data.value().plans.filter(p => !p.archived) : []);
    readonly busy = signal(false);
    error = '';
    message = '';
    edit = draft('');
    revision = 0;
    get existingDefault() {
        return this.data.hasValue() && this.data.value().plans.some(p => p.fallback && p.id === this.edit.id);
    }

    get impact() {
        if (this.target()) return 1;
        if (!this.data.hasValue()) return 0;
        const {plans,fallbackCount} = this.data.value();
        if (this.edit.action==='rule') return plans.reduce((n,p) => n+p.count,0);
        const plan = plans.find(p => p.id===this.edit.id);
        return (plan?.count ?? 0) + (this.edit.fallback && !plan?.fallback ? fallbackCount : 0);
    }

    missing(rule: Rule): string[] {
        const missing = new Set<string>();
        const visit = (item: Rule) => {
            for (const key of item.requires ?? []) {
                const dependency = this.rules().get(key);
                if (!dependency || !this.edit.features.includes(key)) missing.add(dependency?.name ?? key);
                else visit(dependency);
            }
        };
        visit(rule);
        return [...missing];
    }

    selectable(items: Rule[]) {
        return items.filter(rule => !this.missing(rule).length);
    }

    open(action:string, fields:Partial<ReturnType<typeof draft>> = {}) {
        const data = this.data.value()!;
        this.editTerm.set('');
        this.revision = data.revision;
        this.edit = {...draft(action), ...structuredClone(fields)};
        this.color.reset(badgeColor(this.edit.badge));
        if (action==='grant' && fields.id && !this.available().some(p => p.id===fields.id)) this.edit.id = null;
        this.error = this.message = '';
    }

    plan(p:Plan, copy=false) {
        this.open('plan',{id:copy ? null : p.id, name:copy ? '' : p.name, description:p.description,
            badge:p.badge,icon:p.icon,features:p.features,fallback:!copy && p.fallback,archived:!copy && p.archived});
    }

    toggle<T>(list:T[], value:T) {
        const i = list.indexOf(value);
        if (i<0) list.push(value);
        else list.splice(i,1);
    }

    selectCategory(items:Rule[]) {
        items = this.selectable(items);
        const list = this.edit.features;
        const remove = items.every(f => list.includes(f.key));
        for (const f of items) if (list.includes(f.key) === remove) this.toggle(list,f.key);
    }

    close() {
        if (!this.busy()) this.edit = draft('');
    }

    readonly supported = passkeysSupported();

    async save(passkey=false) {
        if (this.busy()) return;
        if (this.edit.action==='plan' || this.edit.action==='group') {
            if (this.color.invalid) {
                this.error = 'Gib eine sechsstellige Hex-Farbe ein oder entferne die Farbe.';
                return;
            }
            this.edit.badge = this.color.value ? '#' + this.color.value.replace(/^#/, '') : 'none';
        }
        this.busy.set(true);
        this.error = '';
        try {
            const {password,...values} = structuredClone(this.edit);
            const change = {...values,revision:this.revision,target:this.target()};
            const auth = passkey ? {proof:await this.api.passkey('features/options',change)} : {password};
            await this.api.post('features',{...change,...auth});
            this.edit = draft('');
            this.message = 'Änderungen gespeichert.';
            this.data.reload();
            this.saved.emit();
            await this.site.refreshAccess();
        } catch (e) {
            this.error = this.api.message(e);
            this.edit.password = '';
        } finally {
            this.busy.set(false);
        }
    }
}
