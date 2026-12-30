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

import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { page } from 'vitest/browser';
import { vi } from 'vitest';
import { AccountAccess, CurrentAccountService } from './current-account.service';
import { FeatureAreaComponent, featureGuard, UnavailableFeatureComponent } from '../../shared/feature-area.component';
import { MyFeaturesComponent } from '../../features/settings/my-features.component';
import { provideAppTesting } from '../../../testing/app-test-providers';

function profile(features:AccountAccess['features']) {
    const access: AccountAccess = {
        plan:{id:1,name:'Basis',badge:'none',icon:'none',description:''},
        planId:null,startsAt:null,expiresAt:null,refreshAt:null,features,
    };
    TestBed.inject(CurrentAccountService).account.set({id:1,username:'Test',roles:['ROLE_USER'],status:'active',access});
    return access;
}

const opened = vi.fn();
@Component({template:'Vertraulicher Inhalt'})
class TestPage {
    constructor() { opened(); }
}

it('does not open a blocked page and removes previously loaded data on revocation', async () => {
    TestBed.configureTestingModule({providers:[provideRouter([{
        path:'tmdb',component:FeatureAreaComponent,canActivateChild:[featureGuard],children:[
            {path:'tracklists',component:TestPage},
            {path:'tags',component:TestPage},
        ],
    },{path:'feature/:key',component:UnavailableFeatureComponent}])]});
    const locked = {name:'Tracklisten',mode:'locked'} as const;
    profile({'tracklists.read':locked});
    const harness = await RouterTestingHarness.create('/tmdb/tracklists');
    expect(opened).not.toHaveBeenCalled();
    expect(harness.routeNativeElement?.textContent).toContain('In deinem Tarif nicht enthalten');
    profile({'tracklists.read':{...locked,mode:'granted'}});
    await harness.navigateByUrl('/tmdb/tracklists');
    expect(harness.routeNativeElement?.textContent).toContain('Vertraulicher Inhalt');
    await harness.navigateByUrl('/tmdb/tags');
    expect(harness.routeNativeElement?.textContent).not.toContain('Vertraulicher Inhalt');
    expect(opened).toHaveBeenCalledTimes(1);
    await harness.navigateByUrl('/tmdb/tracklists');
    expect(harness.routeNativeElement?.textContent).toContain('Vertraulicher Inhalt');
    profile({});
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).not.toContain('Vertraulicher Inhalt');
});

it.each([320,1440])('searches granted features locally and links to a real entry page at %i px', async width => {
    await page.viewport(width,800);
    TestBed.configureTestingModule({providers:provideAppTesting()});
    const fixture = TestBed.createComponent(MyFeaturesComponent);
    fixture.componentRef.setInput('access',profile({
        'activities.tags':{name:'Aktivitäten je Tracklist Tag',description:'Verlauf einschränken',mode:'granted'},
        'tracklists.read':{name:'Tracklisten',description:'Übersicht',mode:'granted'},
        'media.season':{name:'Staffeldetails von TMDB',mode:'granted'},
        'tags.delete':{name:'Tags löschen',mode:'locked'},
    }));
    fixture.detectChanges();
    fixture.nativeElement.querySelector('button').click();
    fixture.detectChanges();
    await vi.waitFor(() => expect(document.querySelector('.p-dialog table')).toBeTruthy());
    const dialog = document.querySelector<HTMLElement>('.p-dialog')!;
    expect(dialog.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(dialog.textContent).not.toContain('Tags löschen');
    const opener = dialog.querySelector<HTMLButtonElement>('[aria-label="Suchen"]')!;
    if (width > 640) {
        const heading = dialog.querySelector<HTMLElement>('thead th:last-child')!;
        const text = document.createRange();
        text.selectNodeContents(heading);
        expect(text.getClientRects().length).toBe(1);
        expect(heading.scrollWidth).toBeLessThanOrEqual(heading.clientWidth);
    }
    opener.click();
    fixture.detectChanges();
    const search = dialog.querySelector<HTMLInputElement>('input[type=search]')!;
    expect(document.activeElement).toBe(search);
    expect(opener.hidden).toBe(true);
    search.value = 'verlauf';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(dialog.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(dialog.querySelector('tbody a')?.getAttribute('href')).toBe('/tmdb/tags');
    expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth + 1);
    search.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
    fixture.detectChanges();
    expect(document.activeElement).toBe(opener);
    expect(search.value).toBe('');
    expect(dialog.querySelectorAll('tbody tr')).toHaveLength(2);
    opener.click();
    dialog.querySelector<HTMLButtonElement>('[aria-label="Suche schließen und leeren"]')!.click();
    expect(search.hidden).toBe(true);
    fixture.destroy();
});
