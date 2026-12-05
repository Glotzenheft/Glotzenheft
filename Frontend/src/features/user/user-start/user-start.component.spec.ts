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

import { provideAppTesting } from '../../../testing/app-test-providers';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { UserStartComponent } from './user-start.component';

describe('UserStartComponent', () => {
    let component: UserStartComponent;
    let fixture: ComponentFixture<UserStartComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            providers: provideAppTesting(),
            imports: [UserStartComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(UserStartComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
