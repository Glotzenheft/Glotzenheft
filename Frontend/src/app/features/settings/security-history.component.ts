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
import { HttpClient } from '@angular/common/http';
import { Component, inject, OnInit, output, signal } from '@angular/core';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { firstValueFrom } from 'rxjs';

export const labels = {
    browser_login: 'Im Browser angemeldet',
    mobile_login: 'In der mobilen App angemeldet',
    login_failed: 'Anmeldung fehlgeschlagen',
    browser_restored: 'Im Browser automatisch angemeldet',
    browser_logout: 'Im Browser abgemeldet',
    mobile_logout: 'In der mobilen App abgemeldet',
    browser_revoked: 'Browsersitzung über die Geräteverwaltung beendet',
    mobile_revoked: 'Mobile Anmeldung über die Geräteverwaltung beendet',
    all_revoked: 'Auf allen Geräten abgemeldet',
    refresh_reused: 'Mobile Anmeldung beendet, weil ein verbrauchtes Refresh-Token erneut verwendet wurde',
    email_linked: 'E-Mail-Adresse verknüpft',
    email_changed: 'E-Mail-Adresse geändert',
    email_removed: 'E-Mail-Adresse entfernt',
    email_protected: 'Zusätzlichen E-Mail-Code aktiviert',
    email_relaxed: 'Zusätzlichen E-Mail-Code deaktiviert',
    password_changed: 'Passwort geändert',
    mfa_enabled: 'Zwei-Faktor-Anmeldung aktiviert',
    passkey_added: 'Passkey hinzugefügt',
    passkey_removed: 'Passkey entfernt',
    passkey_code_on: 'Zusätzlicher Code bei Passkey-Anmeldung aktiviert',
    passkey_code_off: 'Zusätzlicher Code bei Passkey-Anmeldung deaktiviert',
    mfa_replaced: 'Authenticator-App gewechselt',
    mfa_disabled: 'Zwei-Faktor-Anmeldung deaktiviert',
    recovery_renewed: 'Wiederherstellungscodes erneuert',
    recovery_used: 'Wiederherstellungscode verwendet',
    roles_changed: 'Rollen geändert',
    status_changed: 'Kontostatus geändert',
};

interface SecurityEvent {
    type: keyof typeof labels;
    occurredAt: number;
}

@Component({
    selector: 'app-security-history',
    imports: [DatePipe, DialogModule],
    templateUrl: './security-history.component.html',
    styleUrl: './security-history.component.css',
})
export class SecurityHistoryComponent implements OnInit {
    private readonly http = inject(HttpClient);
    readonly closed = output<void>();
    readonly labels = labels;
    readonly events = signal<SecurityEvent[]>([]);
    readonly state = signal<'loading' | 'ready' | 'error'>('loading');

    ngOnInit(): void {
        void this.load();
    }

    async load(): Promise<void> {
        this.state.set('loading');
        try {
            const events = await firstValueFrom(this.http.get<SecurityEvent[]>('/api/auth/security-events', {
                timeout: 8000, transferCache: false,
            }));
            this.events.set(events);
            this.state.set('ready');
        } catch {
            this.state.set('error');
        }
    }
}
