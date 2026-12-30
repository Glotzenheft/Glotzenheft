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

import { Component, computed, inject } from '@angular/core';
import { ActivatedRoute, CanActivateChildFn, Router, RouterOutlet } from '@angular/router';
import { CurrentAccountService } from '../core/auth/current-account.service';
import { FeatureAccess, FeatureKey } from '../core/auth/feature-access';
import { FeatureNoticeComponent } from './feature-notice.component';

// The router may reuse an existing outlet before the next change detection pass.
export const featureGuard: CanActivateChildFn = (_, state) => {
    const access = inject(FeatureAccess);
    const key = access.pageKey(state.url);
    return !key || access.allowed(key) || inject(Router).createUrlTree(['/feature',key]);
};

@Component({
    imports:[FeatureNoticeComponent],
    template:`
        @if (access.visible(key)) { <app-feature-notice [feature]="key" /> }
        @else { <p role="status">Diese Seite ist nicht verfügbar.</p> }
    `,
})
export class UnavailableFeatureComponent {
    readonly access = inject(FeatureAccess);
    readonly key = inject(ActivatedRoute).snapshot.params['key'] as FeatureKey;
}

@Component({
    selector:'app-feature-area',
    imports:[RouterOutlet, FeatureNoticeComponent],
    styles:`
        :host {display:contents}
        details {margin:.5rem 0;padding:.3rem .8rem}
        summary {cursor:pointer;padding:.5rem;overflow-wrap:anywhere;border-radius:1rem}
        summary:is(:hover,:focus-visible) {background:var(--glass-hover)}
    `,
    template:`
        @let key = pageFeature();
        @if (key && !access.allowed(key)) {
            @if (access.visible(key)) { <app-feature-notice [feature]="key" /> }
            @else { <p role="status">Diese Seite ist nicht verfügbar.</p> }
        } @else {
            @if (restrictedActions().length) {
                <details class="glass-surface">
                    <summary>Gesperrte Funktionen ({{restrictedActions().length}})</summary>
                    @for (action of restrictedActions(); track action) {
                        <app-feature-notice [feature]="action" />
                    }
                </details>
            }
            @for (revision of [permissions()]; track revision) {
                <router-outlet />
            }
        }
    `,
})
export class FeatureAreaComponent {
    private readonly router = inject(Router);
    private readonly profile = inject(CurrentAccountService).account;
    readonly access = inject(FeatureAccess);
    readonly url = computed(() => this.router.lastSuccessfulNavigation()?.finalUrl?.toString()
        ?? this.router.routerState.snapshot.url);
    readonly pageFeature = computed(() => this.access.pageKey(this.url()));
    readonly restrictedActions = computed(() => this.access.actionKeys(this.url())
        .filter(key => this.access.visible(key) && !this.access.allowed(key)));

    // Recreate resource views and their local caches only when effective grants change.
    readonly permissions = computed(() => Object.entries(this.profile()?.access?.features ?? {})
        .filter(([,feature]) => feature.mode === 'granted').map(([key]) => key).sort().join(','));
}
