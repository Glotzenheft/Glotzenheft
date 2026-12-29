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
import { afterRenderEffect, Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { SelectModule } from '@openng/optimus-ui/select';
import { ToggleSwitchModule } from '@openng/optimus-ui/toggleswitch';
import { Account, accountDate, AdminApi, Page, PlanSummary, statusNames } from './admin-api';

const choices = (names: Record<string,string>) => Object.entries(names).map(([value,label]) => ({value,label}));

@Component({
    imports: [FormsModule, DialogModule, InputTextModule, SelectModule, ToggleSwitchModule, RouterLink, DatePipe],
    templateUrl: './users.component.html',
    styleUrl: './users.component.css',
})
export class UsersComponent {
    private readonly router = inject(Router);
    private readonly route = inject(ActivatedRoute);
    private readonly initial = this.route.snapshot.queryParamMap;
    readonly names = statusNames;
    readonly accountDate = accountDate;
    readonly sorts = choices({new:'Neueste',old:'Älteste',name:'Name A–Z',plan:'Tarif',login:'Letzter Login',id:'ID'});
    readonly filters = [
        {key:'status',label:'Status',options:choices({'':'Alle',...statusNames})},
        {key:'role',label:'Rolle',options:choices({'':'Alle',admin:'Administrator',user:'Nur Benutzer'})},
        {key:'security',label:'Sicherheit',options:choices({'':'Alle',mfa:'Mit TOTP',none:'Ohne TOTP',passkey:'Mit Passkey',verified:'E-Mail bestätigt'})},
    ];
    readonly columns = choices({plan:'Tarif',role:'Rolle',status:'Status',security:'Sicherheit',created:'Erstellt',last:'Letzter Login'});
    readonly shown: Record<string,boolean> = {plan:true,role:true,status:true,security:true,created:true,last:true};
    readonly query = signal({
        plan:this.initial.get('plan') ?? '', q: this.initial.get('q') ?? '', sort:this.initial.get('sort') ?? 'new',
        page: Math.max(1,Number(this.initial.get('page')) || 1),
        status:this.initial.get('status') ?? '', role:this.initial.get('role') ?? '', security:this.initial.get('security') ?? '',
    });
    readonly data = inject(AdminApi).read<Page<Account> & {plans:PlanSummary[]}>(() => {
        const params = new URLSearchParams();
        for (const [k,v] of Object.entries(this.query())) if (v) params.set(k,String(v));
        return 'users?'+params;
    });
    readonly total = computed(() => this.data.hasValue() ? this.data.value().total : 0);
    readonly pages = computed(() => Math.max(1,Math.ceil(this.total()/25)));
    readonly active = computed(() => !!(this.query().plan || this.query().status || this.query().role || this.query().security));
    private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
    searching = !!this.query().q;
    term = this.query().q;
    dialog = '';
    draft: Record<string,string> = {};

    constructor() {
        afterRenderEffect(() => { this.field()?.nativeElement.focus(); });
    }

    update(change: Partial<ReturnType<typeof this.query>>) {
        this.query.update(q => ({...q,page:1,...change}));
        void this.router.navigate([], {relativeTo:this.route, queryParams:this.query(), replaceUrl:true});
    }

    search() {
        if (this.searching) this.update({q:this.term.trim()});
        else this.searching = true;
    }

    closeSearch() {
        this.searching = false;
        this.term = '';
        if (this.query().q) this.update({q:''});
    }

    filter() {
        const {plan,role,status,security} = this.query();
        this.draft = {plan,role,status,security};
        const plans = this.data.hasValue() ? this.data.value().plans ?? [] : [];
        this.filters.splice(3,1,{key:'plan',label:'Tarif',options:[{label:'Alle',value:''},
            ...plans.map(p => ({label:p.name,value:String(p.id)}))]});
        this.dialog = 'Filtern';
    }
}
