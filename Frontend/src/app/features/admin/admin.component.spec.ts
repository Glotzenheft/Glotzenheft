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

import { HttpTestingController } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, RouterOutlet, withComponentInputBinding } from '@angular/router';
import { provideOptimus } from '@openng/optimus-ui/config';
import { page } from 'vitest/browser';
import { vi } from 'vitest';
import { MessageService } from '@openng/optimus-ui/api';
import { AppComponent } from '../../app.component';
import { SiteService } from '../../core/settings/site.service';
import { provideAppTesting } from '../../../testing/app-test-providers';
import { CurrentAccountService } from '../../core/auth/current-account.service';
import { glassPreset } from '../../core/layout/glass-preset';
import { ADMIN_ROUTES } from './admin.routes';

@Component({imports:[RouterOutlet], template:'<router-outlet />'})
class Host {}

@Component({template:'Startseite'})
class Home {}

async function render(path: string, admin = true, shell = false) {
    TestBed.configureTestingModule({
        providers: [
            ...provideAppTesting(),
            provideOptimus({theme:{preset:glassPreset}}),
            provideRouter([{path:'admin',children:ADMIN_ROUTES},{path:'',component:Home}], withComponentInputBinding()),
        ],
    });
    TestBed.inject(CurrentAccountService).account.set({
        id:1, username:'Test', roles:admin ? ['ROLE_USER','ROLE_ADMIN'] : ['ROLE_USER'], status:'active',
    });
    const fixture = shell ? TestBed.createComponent(AppComponent) : TestBed.createComponent(Host);
    fixture.detectChanges();
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/admin'+path);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const host: HTMLElement = fixture.nativeElement;
    const tick = async () => {
        await new Promise(resolve => setTimeout(resolve, 0));
        fixture.detectChanges();
        await new Promise(resolve => setTimeout(resolve, 0));
        fixture.detectChanges();
    };
    return {host,http,tick,router};
}

const until = () => Math.floor(Date.now()/1000)+900;
const user = {id:2,username:'Beispiel',admin:false,mfa:true,verified:true,status:'active',passkeys:2,
    createdAt:'2026-01-12 12:34:56',lastLogin:null,suspendedUntil:null};

it('redirects a normal account without loading administrative data', async () => {
    const {host,http} = await render('/users',false);
    expect(host.textContent).toContain('Startseite');
    http.verify();
});

it.each([320,1440])('keeps users, search and pagination inside the viewport at %i px',async width => {
    await page.viewport(width,850);
    const {host,http,tick} = await render('/users');
    http.expectOne('/api/admin/access').flush({until:until()});
    await tick();
    http.expectOne('/api/admin/users?sort=new&page=1').flush({items:[user],total:1});
    await tick();
    expect(host.textContent).toContain('12.01.2026');
    const toolbar = host.querySelector<HTMLElement>('.tools')!;
    const check = () => {
        expect(toolbar.scrollWidth).toBeLessThanOrEqual(toolbar.clientWidth+1);
        expect(host.querySelector('table')!.getBoundingClientRect().right).toBeLessThanOrEqual(width+1);
        if (width>1000) {
            const ys = [...toolbar.querySelectorAll('button,p-select')].map(e => e.getBoundingClientRect().top);
            expect(Math.max(...ys)-Math.min(...ys)).toBeLessThan(2);
        }
    };
    check();
    host.querySelector<HTMLButtonElement>('[aria-label="Suchen"]')!.click();
    await tick();
    check();
    const field = host.querySelector<HTMLInputElement>('input[type=search]')!;
    expect(document.activeElement).toBe(field);
    vi.useFakeTimers({toFake:['setTimeout','clearTimeout']});
    try {
        field.value = 'Bei';
        field.dispatchEvent(new Event('input'));
        vi.advanceTimersByTime(300);
        field.value = 'Beispiel';
        field.dispatchEvent(new Event('input'));
        vi.advanceTimersByTime(399);
        TestBed.tick();
        http.expectNone(req => req.url === '/api/admin/users');
        vi.advanceTimersByTime(1);
        TestBed.tick();
        http.expectOne('/api/admin/users?q=Beispiel&sort=new&page=1').flush({items:[user],total:1});
        field.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
        vi.advanceTimersByTime(400);
        TestBed.tick();
        http.expectOne('/api/admin/users?sort=new&page=1').flush({items:[user],total:1});
    } finally {
        vi.useRealTimers();
    }
    await tick();
    expect(host.querySelector('input[type=search]')).toBeNull();
    http.verify();
});

it('only opens a detail route after fresh proof and clears the view on lock', async () => {
    const {host,http,tick} = await render('/users/2');
    http.expectOne('/api/admin/access').flush({until:0});
    await tick();
    http.expectNone('/api/admin/users/2');
    const type = (name: string,value: string) => {
        const input = host.querySelector<HTMLInputElement>('input[name='+name+']')!;
        input.value=value;
        input.dispatchEvent(new Event('input'));
    };
    type('password','example');
    type('code','123456');
    host.querySelector('form')!.requestSubmit();
    await tick();
    const unlock = http.expectOne('/api/admin/unlock');
    expect(unlock.request.body.code).toBe('123456');
    unlock.flush({until:until()});
    await tick();
    http.expectOne('/api/admin/users/2').flush({user,devices:[],events:[],history:[]});
    await tick();
    expect(host.textContent).toContain('Beispiel');
    host.querySelector<HTMLButtonElement>('.admin-head .lock-admin')!.click();
    http.expectOne('/api/admin/lock').flush({until:0});
    await tick();
    expect(host.textContent).not.toContain('Beispiel');
    expect(host.querySelector<HTMLInputElement>('input[type=password]')?.value).toBe('');
    http.verify();
});

it.each([true,false])('resets the running timer without leaving the current view (passkey: %s)', async key => {
    await page.viewport(key ? 320 : 1440,850);
    const {host,http,tick} = await render('/users/2');
    http.expectOne('/api/admin/access').flush({until:Math.floor(Date.now()/1000)+45});
    await tick();
    http.expectOne('/api/admin/users/2').flush({user,devices:[],events:[],history:[]});
    await tick();
    const header = host.querySelector<HTMLElement>('.admin-head')!;
    const lock = header.querySelector<HTMLElement>('.lock-admin')!;
    const renew = header.querySelector<HTMLButtonElement>('.renew-timer')!;
    expect(renew.getBoundingClientRect().right).toBeLessThanOrEqual(lock.getBoundingClientRect().left);
    expect(header.scrollWidth).toBeLessThanOrEqual(header.clientWidth+1);
    renew.click();
    await tick();
    const dialog = document.querySelector<HTMLElement>('.admin-dialog')!;
    expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth+1);
    if (key) {
        const get = vi.spyOn(navigator.credentials,'get').mockResolvedValue({type:'public-key'} as Credential);
        try {
            dialog.querySelector<HTMLButtonElement>('.passkey-action')!.click();
            http.expectOne('/api/admin/renew/options').flush({token:'renew',options:{challenge:'YWJj'}});
            await tick();
        } finally { get.mockRestore(); }
    } else {
        const field = dialog.querySelector<HTMLInputElement>('input[type=password]')!;
        field.value = 'Beispiel';
        field.dispatchEvent(new Event('input'));
        dialog.querySelector('form')!.requestSubmit();
    }
    const request = http.expectOne('/api/admin/renew');
    expect(request.request.body).toEqual(key ? {proof:expect.objectContaining({token:'renew'})} : {password:'Beispiel'});
    request.flush({until:until()});
    await tick();
    expect(document.querySelector('#admin-renew')).toBeNull();
    expect(lock.textContent).toMatch(/1[45]:/);
    expect(host.textContent).toContain('Beispiel');
    http.verify();
});

it('clears a rejected password and closes the renewal dialog if the grant has expired', async () => {
    const {host,http,tick} = await render('/users/2');
    const deadline = until();
    http.expectOne('/api/admin/access').flush({until:deadline});
    await tick();
    http.expectOne('/api/admin/users/2').flush({user,devices:[],events:[],history:[]});
    await tick();
    host.querySelector<HTMLButtonElement>('.renew-timer')!.click();
    await tick();
    const form = document.querySelector<HTMLFormElement>('#admin-renew')!;
    const password = form.querySelector<HTMLInputElement>('input[type=password]')!;
    for (const until of [deadline, 0]) {
        password.value = 'wrong';
        password.dispatchEvent(new Event('input'));
        form.requestSubmit();
        http.expectOne('/api/admin/renew').flush({}, {status:403,statusText:'Forbidden'});
        await tick();
        http.expectOne('/api/admin/access').flush({until});
        await tick();
        if (until) {
            expect(password.value).toBe('');
            expect(form.querySelector('[role=alert]')?.textContent).toContain('Freigabe verweigert');
            expect(host.textContent).toContain('Beispiel');
        }
    }
    expect(document.querySelector('#admin-renew')).toBeNull();
    expect(host.querySelector('.renew-timer')).toBeNull();
    expect(host.textContent).toContain('Adminbereich freigeben');
    expect(host.textContent).not.toContain('Beispiel');
    http.verify();
});

it.each([320,1440])('keeps all suspension actions visible even for legacy dates at %i px', async width => {
    await page.viewport(width,850);
    const {host,http,tick} = await render('/users/2');
    http.expectOne('/api/admin/access').flush({until:until()});
    await tick();
    http.expectOne('/api/admin/users/2').flush({user:{...user,createdAt:'0000-00-00 00:00:00'},devices:[],events:[],history:[]});
    await tick();
    expect(host.textContent).toContain('Unbekannt');
    expect(host.querySelectorAll('article .danger')).toHaveLength(2);
    host.querySelector<HTMLButtonElement>('article .danger')!.click();
    await tick();
    const form = document.querySelector<HTMLFormElement>('#admin-action')!;
    const footer = document.querySelector<HTMLElement>('.admin-dialog footer')!;
    const buttons = [...footer.querySelectorAll('button')].map(b => b.getBoundingClientRect());
    expect(buttons).toHaveLength(3);
    expect(footer.clientWidth).toBeGreaterThan(220);
    for (const button of buttons) {
        expect(button.left).toBeGreaterThanOrEqual(footer.getBoundingClientRect().left);
        expect(button.right).toBeLessThanOrEqual(footer.getBoundingClientRect().right);
        if (width > 850) expect(button.top).toBeCloseTo(buttons[0].top,0);
    }
    expect(buttons[1].right).toBeLessThan(buttons[2].left);
    expect(form.querySelector<HTMLInputElement>('[name=username]')?.value).toBe('Test');
    for (const [name,value] of [['reason','Testfall'],['password','Testpasswort'],['days','3'],['publicMessage','Hinweis']]) {
        const field = form.querySelector<HTMLInputElement>('[name='+name+']')!;
        field.value = value;
        field.dispatchEvent(new Event('input'));
    }
    document.querySelector<HTMLButtonElement>('button[form=admin-action]')!.click();
    await tick();
    const request = http.expectOne('/api/admin/users/2/actions');
    expect(request.request.body).toMatchObject({action:'suspend',days:3,password:'Testpasswort',reason:'Testfall',message:'Hinweis'});
    request.flush({ok:true});
    await tick();
    http.expectOne('/api/admin/users/2').flush({user:{...user,status:'suspended'},devices:[],events:[],history:[]});
    await tick();
    expect(host.textContent).toContain('Entsperren');
    http.verify();
});

it.each([
    ['active','suspend','Sperren','suspended'],
    ['active','deactivate','Deaktivieren','deactivated'],
    ['suspended','activate','Entsperren','active'],
    ['deactivated','activate','Reaktivieren','active'],
])('confirms %s → %s (%s) using a passkey without a password', async (status, action, label, next) => {
    const {host,http,tick} = await render('/users/2');
    http.expectOne('/api/admin/access').flush({until:until()});
    await tick();
    http.expectOne('/api/admin/users/2').flush({user:{...user,status},devices:[],events:[],history:[]});
    await tick();
    const button = [...host.querySelectorAll<HTMLButtonElement>('article button')].find(b => b.textContent.trim() === label);
    expect(button).toBeDefined();
    button!.click();
    await tick();
    const dialog = document.querySelector<HTMLElement>('.admin-dialog')!;
    const key = dialog.querySelector<HTMLButtonElement>('.passkey-action')!;
    expect(dialog.querySelector('.p-dialog-title')?.textContent).toContain(label);
    expect(key.classList.contains('footer-primary')).toBe(action === 'activate');
    key.click();
    await tick();
    expect(dialog.querySelector('[name=reason]')?.classList.contains('p-invalid')).toBe(true);
    expect(dialog.querySelector('[name=password]')?.classList.contains('p-invalid')).toBe(false);
    const reason = dialog.querySelector<HTMLInputElement>('[name=reason]')!;
    reason.value = 'Nur intern';
    reason.dispatchEvent(new Event('input'));
    expect(!!dialog.querySelector('[name=publicMessage]')).toBe(action === 'suspend');
    const credential = vi.spyOn(navigator.credentials,'get').mockResolvedValue({type:'public-key'} as Credential);
    try {
        key.click();
        const options = http.expectOne('/api/admin/users/2/actions/options');
        const fields = {action,reason:'Nur intern',...(action==='suspend' ? {days:0,message:''} : {})};
        expect(options.request.body).toEqual(fields);
        options.flush({token:'confirm',options:{challenge:'YWJj'}});
        await tick();
        const save = http.expectOne('/api/admin/users/2/actions');
        expect(save.request.body).toEqual({...fields,proof:{token:'confirm',credential:expect.any(String)}});
        save.flush({ok:true});
        await tick();
        http.expectOne('/api/admin/users/2').flush({user:{...user,status:next},devices:[],events:[],history:[]});
        await tick();
        if (next === 'active') {
            expect(host.querySelectorAll('article .danger')).toHaveLength(2);
        } else {
            expect(host.textContent).toContain(action === 'suspend' ? 'Unbefristet gesperrt' : 'Das Konto ist stillgelegt');
            expect(host.querySelector('article .danger')).toBeNull();
        }
        http.verify();
    } finally { credential.mockRestore(); }
});

it('renders registration metrics and loads both ECharts modules',async () => {
    await page.viewport(1440,850);
    const {host,http,tick} = await render('');
    http.expectOne('/api/admin/access').flush({until:until()});
    await tick();
    http.expectOne('/api/admin/dashboard').flush({
        counts:{total:5,active:4,suspended:1,deactivated:0,week:1,month:3,mfa:1,passkeys:1,browser:4,mobile:0,failed:0},
        series:{'2026-01-15':2,'2026-01-16':1},rights:[],recent:[],
    });
    await tick();
    expect(host.textContent).toContain('15.01.2026');
    await expect.poll(() => host.querySelectorAll('canvas').length).toBeGreaterThanOrEqual(2);
    const charts = host.querySelectorAll('.dashboard-charts article');
    expect(charts[0].textContent).toContain('Kontostatus');
    const [a,b] = [...charts].map(chart => chart.getBoundingClientRect());
    expect(a.height).toBeCloseTo(b.height,0);
    expect(a.width).toBeCloseTo(b.width,0);
    expect(a.right).toBeLessThan(b.left);
    http.verify();
});

const policy = {registration:'verified', maintenance:false, notice:'', idle:30, minutes:15, invited:'', rememberDays:7, revision:1};
const config = {settings:policy,environment:'test',mail:'Testtransport'};

it('aligns the banner, scrolled toolbar and system footer with the sidebar', async () => {
    await page.viewport(1440,730);
    const {host,http,tick,router} = await render('/users',true,true);
    http.expectOne('/api/admin/access').flush({until:until()});
    await tick();
    http.expectOne('/api/admin/users?sort=new&page=1').flush({items:Array.from({length:25},(_,i)=>({...user,id:i+2})),total:25});
    await tick();
    const content = host.querySelector<HTMLElement>('.content')!;
    const rect = (selector:string) => host.querySelector(selector)!.getBoundingClientRect();
    const rail = rect('.rail');
    content.scrollTop = 320;
    expect(rect('.tools').top).toBeCloseTo(rail.top,0);
    content.scrollTop = 0;
    TestBed.inject(SiteService).info.set({...policy,registration:'open',notice:'Neuer Hinweis'});
    await tick();
    expect(rect('.site-notice').top).toBeCloseTo(rail.top,0);
    await router.navigateByUrl('/admin/system');
    await tick();
    http.expectOne('/api/admin/system').flush(config);
    await tick();
    for (const y of [0,content.scrollHeight]) {
        content.scrollTop = y;
        expect(rect('app-admin-system footer').bottom).toBeCloseTo(rail.bottom,0);
    }
    http.verify();
});

it('explains failed logins without inventing a cause for older events',async () => {
    const {host,http,tick} = await render('/security');
    http.expectOne('/api/admin/access').flush({until:until()});
    await tick();
    const event = {userId:2,username:'Marie',occurredAt:1700000000};
    http.expectOne('/api/admin/dashboard').flush({counts:{failed:2},failures:[
        {...event,id:1,failure:'password',channel:'browser'}, {...event,id:2,failure:null,channel:null},
    ]});
    await tick();
    expect(host.textContent).toContain('Falsches Passwort');
    expect(host.textContent).toContain('Browser');
    expect(host.textContent).toContain('Ursache nicht erfasst');
    expect(host.querySelector('a[href="/admin/users/2"]')?.textContent).toContain('Marie');
    http.verify();
});

it.each([true,false])('saves system changes and resets validation (passkey: %s)',async key => {
    await page.viewport(key ? 320 : 1440,850);
    const {host,http,tick} = await render('/system');
    const toast = vi.spyOn(TestBed.inject(MessageService),'add');
    const credential = vi.spyOn(navigator.credentials,'get').mockResolvedValue({type:'public-key'} as Credential);
    try {
        http.expectOne('/api/admin/access').flush({until:0});
        await tick();
        host.querySelector<HTMLButtonElement>('form button[type=button]')!.click();
        http.expectOne('/api/admin/options').flush({token:'unlock',options:{challenge:'YWJj'}});
        await tick();
        const unlock = http.expectOne('/api/admin/unlock');
        expect(Object.keys(unlock.request.body)).toEqual(['proof']);
        unlock.flush({until:until()});
        await tick();
        http.expectOne('/api/admin/system').flush(structuredClone(config));
        await tick();
        const form = host.querySelector('form')!;
        expect(form.scrollWidth).toBeLessThanOrEqual(form.clientWidth+1);
        form.requestSubmit();
        await tick();
        expect(form.querySelectorAll('input.p-invalid')).toHaveLength(2);
        expect(toast).toHaveBeenCalledWith(expect.objectContaining({severity:'error'}));
        const type = (name:string,value:string) => {
            const field = form.querySelector<HTMLInputElement>('input[name='+name+']')!;
            field.value = value;
            field.dispatchEvent(new Event('input'));
        };
        type('reason','Wartung vorbereiten');
        if (key) {
            form.querySelector<HTMLButtonElement>('button.end')!.click();
            const options = http.expectOne('/api/admin/system/options');
            expect(options.request.body).toEqual({...policy,reason:'Wartung vorbereiten'});
            options.flush({token:'change',options:{challenge:'YWJj'}});
            await tick();
        } else {
            type('password','Testpasswort');
            form.requestSubmit();
        }
        const save = http.expectOne('/api/admin/system');
        expect(save.request.body.password).toBe(key ? undefined : 'Testpasswort');
        expect(save.request.body.proof?.token).toBe(key ? 'change' : undefined);
        save.flush({ok:true});
        await tick();
        http.expectOne('/api/site').flush(policy);
        http.expectOne('/api/admin/system').flush(config);
        await tick();
        expect(form.querySelectorAll('.p-invalid,.ng-invalid')).toHaveLength(0);
        expect(form.querySelector<HTMLInputElement>('[name=reason]')!.value).toBe('');
        expect(toast).toHaveBeenCalledWith(expect.objectContaining({severity:'success'}));
        http.verify();
    } finally {
        credential.mockRestore();
        toast.mockRestore();
    }
});

const plans = [
    {id:1,name:'Standard',fallback:true,archived:false,count:2,features:['example.summary'],description:'',badge:'none',icon:'star'},
    {id:2,name:'Premium',fallback:false,archived:false,count:0,features:[],description:'',badge:'gold',icon:'star'},
];
const catalog = {
    revision:5, plans, groups:[], features:[{key:'example.summary',name:'Testauswertung',category:'Tests',
        description:'Nur für Tests',state:'released',mode:'locked',requiresPlan:true,groups:[],configured:true}],
};

it.each([320,1440])('renders dynamic plan columns, search and edit dialog at %i px', async width => {
    await page.viewport(width,850);
    const {host,http,tick} = await render('/plans');
    http.expectOne('/api/admin/access').flush({until:until()});
    await tick();
    http.expectOne('/api/admin/features').flush(catalog);
    await tick();
    expect(host.querySelectorAll('thead th').length).toBe(4);
    expect(host.querySelector('tbody')?.textContent).toContain('Testauswertung');
    expect(host.scrollWidth).toBeLessThanOrEqual(width+1);
    host.querySelector<HTMLButtonElement>('[aria-label="Suchen"]')!.click();
    await tick();
    const search = host.querySelector<HTMLInputElement>('input[type=search]')!;
    expect(document.activeElement).toBe(search);
    expect(host.scrollWidth).toBeLessThanOrEqual(width+1);
    search.value = 'unbekannt';
    search.dispatchEvent(new Event('input'));
    await tick();
    expect(host.textContent).toContain('Keine Treffer');
    search.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
    await tick();
    expect(host.textContent).toContain('Testauswertung');
    host.querySelector<HTMLButtonElement>('thead button')!.click();
    await tick();
    const dialog = document.querySelector<HTMLElement>('.admin-dialog')!;
    expect(dialog.textContent).toContain('Standardtarif');
    const header = dialog.querySelector<HTMLElement>('.p-dialog-header')!;
    expect(header.scrollWidth).toBeLessThanOrEqual(header.clientWidth + 1);
    const liveSearch = header.querySelector<HTMLInputElement>('input[type=search]')!;
    expect(liveSearch.getBoundingClientRect().width).toBeGreaterThan(80);
    expect(header.querySelectorAll('button')).toHaveLength(1);
    expect(dialog.getBoundingClientRect().right).toBeLessThanOrEqual(width+1);
    expect(dialog.querySelector('footer')!.getBoundingClientRect().bottom).toBeLessThanOrEqual(851);
    http.verify();
});

it('ranks matching categories and feature names before incidental matrix matches', async () => {
    const {host,http,tick} = await render('/plans');
    http.expectOne('/api/admin/access').flush({until:until()});
    await tick();
    const base = catalog.features[0];
    http.expectOne('/api/admin/features').flush({...catalog, features:[
        {...base,key:'activities.tags',category:'Aktivitäten',name:'Aktivitäten je Tracklist Tag'},
        {...base,key:'activities.tracklists',category:'Aktivitäten',name:'Tracklistenaktivitäten'},
        {...base,key:'tracklists.create',category:'Tracklisten',name:'Tracklisten erstellen'},
        {...base,key:'tracklists.read',category:'Tracklisten',name:'Tracklisten anzeigen'},
    ]});
    await tick();
    host.querySelector<HTMLButtonElement>('[aria-label="Suchen"]')!.click();
    await tick();
    const field = host.querySelector<HTMLInputElement>('input[type=search]')!;
    const search = async (term:string) => {
        field.value = term;
        field.dispatchEvent(new Event('input'));
        await tick();
        return [...host.querySelectorAll('tbody .feature')].map(f => f.firstChild?.textContent?.trim());
    };
    expect(await search(' Tracklist ')).toEqual([
        'Tracklisten erstellen','Tracklisten anzeigen','Tracklistenaktivitäten','Aktivitäten je Tracklist Tag',
    ]);
    expect((await search('Tracklisten anzeigen'))[0]).toBe('Tracklisten anzeigen');
    expect((await search(''))[0]).toBe('Aktivitäten je Tracklist Tag');
    http.verify();
});

it('filters tariff switches live and respects prerequisites even in a filtered category', async () => {
    const {host,http,tick} = await render('/plans');
    http.expectOne('/api/admin/access').flush({until:until()});
    await tick();
    const base = catalog.features[0];
    http.expectOne('/api/admin/features').flush({...catalog, features:[
        {...base,key:'tracklists.read',name:'Tracklisten lesen',requires:[]},
        {...base,key:'episodes.manage',name:'Folgen bearbeiten',description:'Einzelne Sichtungen',requires:['tracklists.read']},
        {...base,key:'episodes.bulk',name:'Mehrere Folgen',requires:['episodes.manage']},
    ]});
    await tick();
    host.querySelector<HTMLButtonElement>('thead button')!.click();
    await tick();
    const dialog = document.querySelector<HTMLElement>('.admin-dialog')!;
    const search = dialog.querySelector<HTMLInputElement>('.p-dialog-header input[type=search]')!;
    const filter = async (term:string) => {
        search.value = term;
        search.dispatchEvent(new Event('input'));
        await tick();
    };
    const control = (name:string) => dialog.querySelector<HTMLInputElement>('input[aria-label="'+name+'"]')!;
    await filter('SICHTUNGEN');
    expect(control('Folgen bearbeiten').disabled).toBe(true);
    expect(dialog.textContent).toContain('Benötigt Tracklisten lesen');
    expect(dialog.querySelector<HTMLButtonElement>('.stack button.action-tile:disabled')).toBeTruthy();
    await filter('/tmdb/media/tv');
    expect(control('Mehrere Folgen').disabled).toBe(true);
    expect(dialog.textContent).not.toContain('Testauswertung');
    await filter('Tracklisten lesen');
    control('Tracklisten lesen').click();
    await tick();
    await filter('');
    expect(control('Folgen bearbeiten').disabled).toBe(false);
    control('Folgen bearbeiten').click();
    await tick();
    expect(control('Mehrere Folgen').disabled).toBe(false);
    control('Tracklisten lesen').click();
    await tick();
    expect(control('Mehrere Folgen').disabled).toBe(true);
    http.verify();
});

it('shows only changes to a plan in the audit list', async () => {
    const {host,http,tick} = await render('/audit');
    http.expectOne('/api/admin/access').flush({until:until()});
    await tick();
    http.expectOne('/api/admin/audit?page=1').flush({total:1,items:[{
        id:1,action:'access.plan',occurredAt:123,changes:{
            before:{name:'Basis',features:['media.movies','tags.read']},
            after:{name:'Basis',features:['media.movies','activities.media']},
            added:['Aktivitäten je Medium'],removed:['Tags lesen'],
        },
    }]});
    await tick();
    expect(host.textContent).toContain('Basis');
    expect(host.textContent).toContain('Hinzugefügt: Aktivitäten je Medium');
    expect(host.textContent).toContain('Entfernt: Tags lesen');
    expect(host.textContent).not.toContain('media.movies');
    http.verify();
});

it('assigns a plan to the acting administrator and refreshes the session', async () => {
    const {host,http,tick} = await render('/users/1');
    http.expectOne('/api/admin/access').flush({until:until()});
    await tick();
    const detail = {user:{...user,id:1,admin:true},devices:[],events:[],history:[]};
    http.expectOne('/api/admin/users/1').flush(detail);
    await tick();
    const click = (name:string) => [...host.querySelectorAll('button')].find(b => b.textContent.trim()===name)!.click();
    click('Tarif');
    await tick();
    http.expectOne('/api/admin/features?target=1').flush({...catalog,account:{
        plan:plans[1],planId:2,expiresAt:2000000000,groups:[],exceptions:{},features:{'example.summary':{reason:null}},
    }});
    await tick();
    const row = host.querySelector<HTMLElement>('.account-feature')!;
    expect(row.querySelector('.access-badge')?.textContent).toContain('Kein Zugriff');
    expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth + 1);
    click('Verlängern');
    await tick();
    const dialog = document.querySelector<HTMLElement>('.admin-dialog')!;
    for (const selector of ['textarea','input[type=password]']) {
        const input = dialog.querySelector<HTMLInputElement>(selector)!;
        input.value='Test';
        input.dispatchEvent(new Event('input'));
    }
    await tick();
    dialog.querySelector<HTMLButtonElement>('.footer-primary')!.click();
    const change = http.expectOne('/api/admin/features');
    expect(change.request.body).toMatchObject({action:'grant',target:1,id:2,extend:true,revision:5});
    change.flush({ok:true});
    await tick();
    http.expectOne('/api/auth/me').flush({id:1,username:'Test',roles:['ROLE_ADMIN'],status:'active'});
    http.expectOne('/api/admin/users/1').flush(detail);
    http.match('/api/admin/features?target=1').forEach(req => { if (!req.cancelled) req.flush(catalog); });
    await tick();
    http.verify();
});

it('copies a tariff without inheriting its identity or changing the original selection', async () => {
    const {host,http,tick} = await render('/plans');
    http.expectOne('/api/admin/access').flush({until:until()});
    await tick();
    http.expectOne('/api/admin/features').flush(catalog);
    await tick();
    const button = [...host.querySelectorAll('button')].find(b => b.textContent.trim()==='Duplizieren')!;
    button.click();
    await tick();
    const dialog = document.querySelector<HTMLElement>('.admin-dialog')!;
    const name = dialog.querySelector<HTMLInputElement>('input.p-inputtext:not([type=password])')!;
    expect(name.value).toBe('');
    const color = dialog.querySelector<HTMLInputElement>('app-tag-color input[type=color]')!;
    color.value = '#0a52fe';
    color.dispatchEvent(new Event('input'));
    await tick();
    for (const input of [name,dialog.querySelector<HTMLTextAreaElement>('textarea[maxlength="300"]')!,dialog.querySelector<HTMLInputElement>('input[type=password]')!]) {
        input.value='Kopie';
        input.dispatchEvent(new Event('input'));
    }
    await tick();
    dialog.querySelector<HTMLButtonElement>('.footer-primary')!.click();
    const request = http.expectOne('/api/admin/features');
    expect(request.request.body).toMatchObject({
        action:'plan',name:'Kopie',badge:'#0a52fe',fallback:false,id:null,features:['example.summary'],archived:false,
    });
    request.flush({}, {status:409,statusText:'Conflict'});
    await tick();
    expect(dialog.querySelector('[role=alert]')?.textContent).toContain('Lade die Daten neu');
    expect(dialog.querySelector<HTMLInputElement>('input[type=password]')!.value).toBe('');
    expect(plans[0].name).toBe('Standard');
    http.verify();
});
