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

import { computed, effect, inject, Injectable, linkedSignal, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { MessageService } from '@openng/optimus-ui/api';
import { UC_LogoutOfAccount } from '../../../../../core/use-cases/user/log-out-of-account.use-case';
import { ActivityPageRequestDto, ActivitySortOrder } from '../../shared/models/activity-page';
import { ActivityScope, WatchActivitiesResponse } from '../models/watch-activity';
import { ActivityView } from '../../shared/activity-view';
import { ActivityCache } from '../../shared/activity-cache';
import { WatchActivityService } from './watch-activity.service';
import { ERR_OBJECT_INVALID_AUTHENTICATION } from '../../../../../shared/variables/message-vars';
import { ROUTES_LIST } from '../../../../../shared/variables/routes-list';
import { MediaType } from '../../../media/models/enums/media-type.enum';

interface ActivityTableContext {
    scope?: ActivityScope;
    filterByMediaType: boolean;
}

@Injectable()
export class WatchActivityStateService {
    readonly searchInput = signal('');
    readonly sortOrder = signal<ActivitySortOrder>('desc');
    readonly rows = signal(50);
    readonly filter = signal<MediaType | 'all'>('all');
    readonly view = signal<ActivityView>('grouped');

    private readonly context = signal<ActivityTableContext | null>(null);
    private readonly query = computed(() => {
        const context = this.context();
        if (!context) return null;

        const type = context.filterByMediaType ? this.filter() : 'all';
        const search = this.searchInput();
        return {
            scope: context.scope,
            items_per_page: this.rows(),
            sort_order: this.sortOrder(),
            ...(search && { search }),
            ...(type !== 'all' && { media_type: type }),
        };
    });
    readonly page = linkedSignal({ source: this.query, computation: () => 1 });

    private readonly result = signal<WatchActivitiesResponse | null>(null);
    private readonly busy = signal(true);
    private readonly loadError = signal('');
    readonly response = this.result.asReadonly();
    readonly loading = this.busy.asReadonly();
    readonly error = this.loadError.asReadonly();

    private loadedRevision = 0;
    private readonly attempt = signal(0);
    private readonly cache = inject(ActivityCache, { optional: true });
    private readonly activities = inject(WatchActivityService);
    private readonly logout = inject(UC_LogoutOfAccount);
    private readonly router = inject(Router);
    private readonly messages = inject(MessageService);

    constructor() {
        effect(onCleanup => {
            const query = this.query();
            if (!query) return;

            this.attempt();
            this.loadedRevision = this.cache ? untracked(this.cache.revision) : 0;
            const { scope, ...filters } = query;
            const params: ActivityPageRequestDto = { user_activity_page: this.page(), ...filters };
            const request = this.activities.getPage(params, scope);
            this.busy.set(true);
            this.loadError.set('');
            if (!request) {
                this.busy.set(false);
                this.loadError.set('Bitte melde dich an, um deine Aktivitäten zu sehen.');
                return;
            }

            const page = this.cache && !scope ? this.cache.watch.get(params, request) : request;
            const subscription = page.subscribe({
                next: result => {
                    const lastPage = Math.max(1, result.total_pages);
                    if (result.page > lastPage) {
                        this.page.set(lastPage);
                    } else {
                        this.result.set(result);
                        this.busy.set(false);
                    }
                },
                error: error => {
                    this.busy.set(false);
                    if (error.status === 401) {
                        this.logout.execute();
                        this.messages.add(ERR_OBJECT_INVALID_AUTHENTICATION);
                        void this.router.navigateByUrl(ROUTES_LIST[10].fullUrl);
                    }
                    this.loadError.set(error.status === 0 ? 'Server nicht erreichbar.' : 'Aktivitäten konnten nicht geladen werden.');
                },
            });
            onCleanup(() => subscription.unsubscribe());
        });
    }

    setContext(scope: ActivityScope | undefined, filterByMediaType: boolean): void {
        const current = untracked(this.context);
        const sameScope = current?.scope?.id === scope?.id && current?.scope?.type === scope?.type;
        // Only the mounted table observes invalidation. Keep the current page when returning to this tab.
        const revision = this.cache?.revision() ?? 0;
        if (sameScope && current?.filterByMediaType === filterByMediaType) {
            if (revision !== this.loadedRevision) {
                this.result.set(null);
                this.retry();
            }
            return;
        }

        if (!sameScope) this.result.set(null);
        this.context.set({ scope, filterByMediaType });
    }

    reverseSort(): void {
        this.sortOrder.update(order => order === 'desc' ? 'asc' : 'desc');
    }

    retry(): void {
        this.attempt.update(value => value + 1);
    }
}

export const WATCH_ACTIVITY_STATE_PROVIDERS = [WatchActivityStateService, UC_LogoutOfAccount];
