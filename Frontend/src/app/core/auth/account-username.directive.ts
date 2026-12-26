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

import { Directive, inject } from '@angular/core';
import { CurrentAccountService } from './current-account.service';

// Give password managers the real login identifier on reauthentication forms.
@Directive({
    selector: 'input[appAccountUsername]',
    host: {
        type: 'text', name: 'username', autocomplete: 'username', hidden: '', readonly: '',
        '[value]': "account()?.username ?? ''",
    },
})
export class AccountUsernameDirective {
    readonly account = inject(CurrentAccountService).account;
}
