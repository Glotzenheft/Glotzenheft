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

import { FeatureAccess } from '../../../../../../core/auth/feature-access';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Params, Router } from '@angular/router';
import { Tab, TabList, Tabs } from '@openng/optimus-ui/tabs';
import { filter, map, startWith, tap } from 'rxjs';
import { ACTIVITY_PATHS } from '../../../../../../core/constants/paths.constants';

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'app-activity-tabs',
    imports: [Tabs, TabList, Tab],
    templateUrl: './activity-tabs.component.html',
    styleUrl: './activity-tabs.component.css',
})
export class ActivityTabsComponent {
    readonly access = inject(FeatureAccess);
    private readonly router = inject(Router);
    private readonly route = inject(ActivatedRoute);

    protected readonly tabs = [
        { route: ACTIVITY_PATHS.watched, label: 'Geschaut' },
        { route: ACTIVITY_PATHS.tracklists, label: 'Tracklisten' },
        { route: ACTIVITY_PATHS.archive, label: 'Episodenarchiv' },
        { route: ACTIVITY_PATHS.seasonArchive, label: 'Staffelarchiv' },
    ];

    private readonly tabParams = new Map<string, Params>();
    protected readonly currentTab = toSignal(this.router.events.pipe(
        filter(event => event instanceof NavigationEnd),
        startWith(null),
        map(() => this.route.snapshot.firstChild?.routeConfig?.path ?? ACTIVITY_PATHS.watched),
        tap(tab => this.tabParams.set(tab, this.route.snapshot.queryParams)),
    ), { requireSync: true });

    protected onTabChange(tab: string | number | undefined): void {
        if (typeof tab === 'string' && tab !== this.currentTab()) {
            void this.router.navigate([tab], { relativeTo: this.route, queryParams: this.tabParams.get(tab) });
        }
    }
}
