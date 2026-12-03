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

import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MEDIA_DETAILS_URLS } from '../../../../core/constants/urls.constants';

interface ArchivedEpisode {
    id: number;
    snapshot: {
        seriesId: number;
        seriesName: string;
        seasonNumber: number;
        episodeNumber: number;
        episodeName: string;
        tracklistName: string;
        watchDate: string | null;
        tracklistVisibility: 'private' | 'friends' | 'public';
        visibilityOverride: 'private' | 'friends' | 'public' | null;
    };
}

@Component({
    selector: 'app-episode-archive',
    standalone: true,
    imports: [ButtonModule, DatePipe, RouterLink],
    templateUrl: './episode-archive.component.html',
})
export class EpisodeArchiveComponent implements OnInit {
    private readonly http = inject(HttpClient);
    private readonly url = '/api/archive/episodes';

    readonly entries = signal<ArchivedEpisode[] | null>(null);
    readonly error = signal('');
    readonly selected = signal<number | null>(null);
    readonly saving = signal(false);
    readonly seriesUrl = MEDIA_DETAILS_URLS.tvUrl;
    readonly visibility = { private: 'Privat', friends: 'Freunde', public: 'Öffentlich' };

    ngOnInit(): void {
        this.load();
    }

    load(): void {
        this.error.set('');
        this.http.get<ArchivedEpisode[]>(this.url).subscribe({
            next: entries => this.entries.set(entries),
            error: () => this.error.set('Das Episodenarchiv konnte nicht geladen werden.'),
        });
    }

    dismiss(id: number): void {
        if (this.saving() || this.selected() !== id) return;
        this.saving.set(true);
        this.error.set('');
        this.http.delete<void>(this.url + '/' + id).subscribe({
            next: () => {
                this.entries.update(entries => entries?.filter(entry => entry.id !== id) ?? []);
                this.selected.set(null);
                this.saving.set(false);
            },
            error: () => {
                this.error.set('Der Archiveintrag konnte nicht entfernt werden.');
                this.saving.set(false);
            },
        });
    }
}
