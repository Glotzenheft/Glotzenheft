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
import { TestBed } from '@angular/core/testing';
import { provideAppTesting } from '../../../testing/app-test-providers';
import { SecurityHistoryComponent } from './security-history.component';

describe('Security history', () => {
    it('retries failed requests and refreshes the account history', async () => {
        TestBed.configureTestingModule({ providers: provideAppTesting() });
        const http = TestBed.inject(HttpTestingController);
        const component = TestBed.createComponent(SecurityHistoryComponent).componentInstance;
        const url = '/api/auth/security-events';
        const first = component.load();
        http.expectOne(url).flush(null, { status: 500, statusText: 'Error' });
        await first;
        expect(component.state()).toBe('error');
        const retry = component.load();
        expect(component.state()).toBe('loading');
        http.expectOne(url).flush([{ type: 'browser_login', occurredAt: 123 }]);
        await retry;
        expect(component.state()).toBe('ready');
        expect(component.labels[component.events()[0].type]).toBe('Im Browser angemeldet');
        const refresh = component.load();
        http.expectOne(url).flush([]);
        await refresh;
        expect(component.events()).toEqual([]);
        http.verify();
    });
});
