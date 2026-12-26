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

import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from '@openng/optimus-ui/button';
import { CurrentAccount, CurrentAccountService } from '../../core/auth/current-account.service';
import { SfwService } from '../../core/settings/sfw.service';
import { ToggleSwitch } from '@openng/optimus-ui/toggleswitch';
import { Select } from '@openng/optimus-ui/select';
import { SliderModule } from '@openng/optimus-ui/slider';
import { IMAGE_MODES, SettingsService } from '../../core/settings/settings.service';
import { SecurityHistoryComponent } from './security-history.component';
import { DeviceSessionsComponent } from './device-sessions.component';
import { AppearanceControlsComponent } from './appearance-controls.component';

@Component({
    selector: 'app-settings',
    imports: [SecurityHistoryComponent, DeviceSessionsComponent, Button, AppearanceControlsComponent, FormsModule, ToggleSwitch, Select, SliderModule],
    templateUrl: './settings.component.html',
    styleUrl: './settings.component.css',
})
export class SettingsComponent {
    readonly historyOpen = signal(false);
    readonly devicesOpen = signal(false);
    readonly account = inject(CurrentAccountService).account.asReadonly();
    readonly statusLabels: Record<CurrentAccount['status'], string> = {
        active: 'Aktiv', pending_verification: 'Unbestätigt', suspended: 'Gesperrt', deactivated: 'Deaktiviert',
    };
    readonly roles = computed(() => this.account()?.roles.map(role => {
        switch (role) {
            case 'ROLE_USER': return 'Benutzer';
            case 'ROLE_ADMIN': return 'Administrator';
            default: return role;
        }
    }).join(', '));
    readonly imageModes = [...IMAGE_MODES];
    readonly sfw = inject(SfwService);
    readonly settings = inject(SettingsService);
    private pending?: Promise<void>;

    async changeSfw(enabled: boolean): Promise<void> {
        if (this.pending) return;
        this.pending = this.sfw.save(enabled);
        await this.pending;
        this.pending = undefined;
    }

    // Do not request the next page with the previous server-side visibility.
    async canLeave(): Promise<boolean> {
        if (!this.pending) return true;
        await this.pending;
        return this.sfw.status() !== 'saveError';
    }
}
