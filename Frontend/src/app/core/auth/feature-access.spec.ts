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

import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { provideAppTesting } from '../../../testing/app-test-providers';
import { UserStartComponent } from '../../../features/user/user-start/user-start.component';
import { ACCOUNT_HINT_KEY } from '../../shared/variables/local-storage-keys';
import { AccountAccess, CurrentAccountService } from './current-account.service';
import { statisticFeatures } from './feature-access';

it('loads only enabled statistics and clears previous data on revocation', () => {
    TestBed.configureTestingModule({providers:provideAppTesting(),imports:[UserStartComponent]});
    const account = TestBed.inject(CurrentAccountService).account;
    const http = TestBed.inject(HttpTestingController);
    const set = (features:AccountAccess['features']) => account.set({
        id:1,username:'Test',roles:['ROLE_USER'],status:'active',
        access:{plan:{id:1,name:'Standard',description:'',badge:'none',icon:'star'},planId:null,
            startsAt:null,expiresAt:null,refreshAt:null,features},
    });
    const old = localStorage.getItem(ACCOUNT_HINT_KEY);
    localStorage.setItem(ACCOUNT_HINT_KEY,'1.test');
    try {
        set({[statisticFeatures.time]:{name:'Zeit',mode:'granted'}});
        const fixture = TestBed.createComponent(UserStartComponent);
        fixture.detectChanges();
        http.expectOne('/api/statistic/watchtime-per-day').flush({'unknown_date':0,'2026-03-01':123});
        expect(fixture.componentInstance.barChartForMediaStatistic).toBeTruthy();
        set({[statisticFeatures.ratings]:{name:'Bewertungen',mode:'granted'}});
        fixture.detectChanges();
        expect(fixture.componentInstance.barChartForMediaStatistic).toBeNull();
        http.expectOne('/api/statistic/user-ratings').flush({no_rating:1});
        expect(fixture.componentInstance.ratingBarChart).toBeTruthy();
        set({[statisticFeatures.ratings]:{name:'Bewertungen',mode:'preview'}});
        fixture.detectChanges();
        expect(fixture.componentInstance.ratingBarChart).toBeNull();
        expect(fixture.nativeElement.textContent).toContain('Vorschau mit Beispieldaten');
        expect(fixture.nativeElement.querySelector('p-chart')).toBeNull();
        http.verify();
    } finally {
        if (old===null) localStorage.removeItem(ACCOUNT_HINT_KEY);
        else localStorage.setItem(ACCOUNT_HINT_KEY,old);
    }
});
