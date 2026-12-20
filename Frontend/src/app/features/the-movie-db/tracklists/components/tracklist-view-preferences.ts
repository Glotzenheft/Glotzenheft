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

import { Injectable, signal } from '@angular/core';
import { accountStorageKey, TRACKLIST_VIEW_PREFIX } from '../../../../core/constants/device-preferences';

interface CardView {
    title: 'tracklistName' | 'mediaName' | 'mediaOriginalName';
    poster: 'season' | 'media' | 'custom';
}

const defaults: CardView = { title: 'tracklistName', poster: 'custom' };

@Injectable()
export class TracklistViewPreferences {
    readonly titles = [
        { label: 'Trackliste', value: 'tracklistName' },
        { label: 'Medium', value: 'mediaName' },
        { label: 'Original', value: 'mediaOriginalName' },
    ];
    readonly posters = [
        { label: 'Staffel', value: 'season' },
        { label: 'Medium', value: 'media' },
        { label: 'Eigenes', value: 'custom' },
    ];
    private readonly key = accountStorageKey(TRACKLIST_VIEW_PREFIX);
    readonly view = signal<CardView>(this.restore());

    update(change: Partial<CardView>): void {
        this.view.update(current => ({ ...current, ...change }));
        if (!this.key) return;
        try {
            localStorage.setItem(this.key, JSON.stringify(this.view()));
        } catch {
            // Keep the selection usable when browser storage is blocked.
        }
    }

    private restore(): CardView {
        if (!this.key) return defaults;
        try {
            const saved = JSON.parse(localStorage.getItem(this.key) ?? 'null');
            return {
                title: this.titles.some(option => option.value === saved?.title) ? saved.title : defaults.title,
                poster: this.posters.some(option => option.value === saved?.poster) ? saved.poster : defaults.poster,
            };
        } catch {
            return defaults;
        }
    }
}
