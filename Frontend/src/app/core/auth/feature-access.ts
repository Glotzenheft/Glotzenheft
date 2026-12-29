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

import { inject, Injectable } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { FeatureKey } from './feature-routes';
import { CurrentAccountService } from './current-account.service';

export const statisticFeatures = {
    ratings: 'statistics.user_ratings',
    time: 'statistics.watch_time_per_day',
} as const;
export const tagStatistics = 'tags.statistics';
export type { FeatureKey } from './feature-routes';

@Injectable({providedIn:'root'})
export class FeatureAccess {
    private readonly profile = inject(CurrentAccountService).account;

    decision(key:FeatureKey) {
        return this.profile()?.access?.features[key];
    }

    // Never expose an authenticated feature when a profile refresh loses its catalog.
    allowed(key: FeatureKey): boolean {
        return !this.profile() || this.canUse(key);
    }

    visible(key: FeatureKey): boolean {
        return !this.profile() || (this.decision(key)?.mode ?? 'hidden') !== 'hidden';
    }

    activityKey(path: string): FeatureKey {
        return path === 'tracklists' ? 'activities.tracklists'
            : path === 'watched' ? 'activities.watch' : 'episodes.archive';
    }

    actionKeys(url:string): FeatureKey[] {
        const path = url.split(/[?#]/)[0];
        const lists: FeatureKey[] = ['tracklists.update','tracklists.delete','tags.assign','tags.bulk'];
        if (path === '/tmdb/tracklists') return [...lists,'tracklists.filters','tracklists.search'];
        if (path === '/tmdb/tags') return ['tags.create'];
        if (path.startsWith('/tmdb/tags/templates')) return ['tags.manage_templates'];
        if (path.startsWith('/tmdb/tags/')) return ['tags.update','tags.delete','tags.assign','tags.bulk'];
        if (path === '/media/multi-search') return ['search.personal_movies','search.personal_series','media.lookup'];
        if (path === '/tmdb/activities/archive' || path === '/tmdb/activities/season-archive') return ['episodes.dismiss'];
        if (/^\/(tmdb\/)?media\/(tv|movie)\//.test(path) && !/\/(activities|recommendations)$/.test(path)) {
            if (!this.allowed('tracklists.read')) return [];
            const actions: FeatureKey[] = [...lists,'tracklists.create','tags.create'];
            if (path.includes('/tv/')) actions.push('episodes.manage','episodes.bulk');
            return actions;
        }
        return [];
    }

    pageKey(url: string): FeatureKey | null {
        const path = url.split(/[?#;]/)[0];
        if (path === '/tmdb/tracklists') return 'tracklists.read';
        if (path.startsWith('/tmdb/tags/templates')) return 'tags.templates';
        if (path.startsWith('/tmdb/tags')) return 'tags.read';
        if (/^\/(tmdb\/)?media\/tv\//.test(path)) return 'media.series';
        if (/^\/(tmdb\/)?media\/movie\//.test(path)) return 'media.movies';
        return null;
    }

    showAnalysis(): boolean {
        return Object.values(statisticFeatures).some(key => (this.decision(key)?.mode ?? 'hidden') !== 'hidden');
    }

    canUse(key:FeatureKey): boolean {
        return this.decision(key)?.mode === 'granted';
    }
}

export const analysisGuard: CanActivateFn = () =>
    inject(FeatureAccess).showAnalysis() || inject(Router).parseUrl('/');
