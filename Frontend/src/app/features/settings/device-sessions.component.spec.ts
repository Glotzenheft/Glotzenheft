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
import { Router } from '@angular/router';
import { MessageService } from '@openng/optimus-ui/api';
import { vi } from 'vitest';
import { provideAppTesting } from '../../../testing/app-test-providers';
import { IT_USER_REPOSITORY } from '../../core/interfaces/user.repository';
import { DeviceSessionsComponent } from './device-sessions.component';

describe('Device sessions', () => {
    const url = '/api/auth/sessions';
    const current = { id: 'this', label: 'Firefox', current: true, createdAt: 1, lastActive: 2, rememberedUntil: null };
    const remote = { ...current, id: 'm_other', label: 'Mobile App · Android', mobileUntil: 10000, current: false };
    let http: HttpTestingController;
    let component: DeviceSessionsComponent;
    const logoutOfAccount = vi.fn();

    beforeEach(() => {
        logoutOfAccount.mockClear();
        TestBed.configureTestingModule({
            providers: [...provideAppTesting(), { provide: IT_USER_REPOSITORY, useValue: { logoutOfAccount } }],
        });
        http = TestBed.inject(HttpTestingController);
        component = TestBed.createComponent(DeviceSessionsComponent).componentInstance;
    });

    afterEach(() => http.verify());

    it('places this browser first and confirms before revoking another session', async () => {
        const load = component.load();
        http.expectOne({ method: 'GET', url }).flush([remote, current]);
        await load;
        expect(component.sessions()).toEqual([current, remote]);
        component.target.set(remote);
        component.cancel();
        expect(component.target()).toBeNull();
        http.expectNone(url + '/m_other');
        component.target.set(remote);
        const revoke = component.revoke();
        http.expectOne({ method: 'DELETE', url: url + '/m_other' }).flush(null);
        await revoke;
        expect(component.sessions()).toEqual([current]);
        expect(logoutOfAccount).not.toHaveBeenCalled();
    });

    it('remains signed in until the server confirms global logout', async () => {
        const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
        const notify = vi.spyOn(TestBed.inject(MessageService), 'add');
        component.target.set('all');
        const attempt = component.revoke();
        http.expectOne({ method: 'DELETE', url }).flush({}, { status: 503, statusText: 'Unavailable' });
        await attempt;
        expect(component.error()).toContain('Abmeldung');
        expect(logoutOfAccount).not.toHaveBeenCalled();
        expect(notify).not.toHaveBeenCalled();
        const retry = component.revoke();
        http.expectOne({ method: 'DELETE', url }).flush(null);
        await retry;
        expect(notify).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Auf allen Geräten abgemeldet' }));
        expect(logoutOfAccount).toHaveBeenCalledTimes(1);
        expect(navigate).toHaveBeenCalledWith('/auth/login', { replaceUrl: true });
    });
});
