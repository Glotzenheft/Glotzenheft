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

import { FeatureAccess } from '../../../../core/auth/feature-access';
import { SpoilerDirective } from '../../../../shared/spoiler.directive';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { MEDIA_DETAILS_URLS } from '../../../../core/constants/urls.constants';
import { TracklistStatusPipe } from '../../../../shared/pipes/tracklist-status/tracklist-status.pipe';

type Visibility = 'private' | 'friends' | 'public';

interface ArchiveSnapshot {
    seriesId: number;
    seriesName: string;
    seasonNumber: number;
    tracklistName: string;
}

interface Sighting {
    episodeNumber: number;
    episodeName: string;
    watchDate: string | null;
    visibilityOverride: Visibility | null;
}

interface EpisodeSnapshot extends ArchiveSnapshot, Sighting {
    tracklistVisibility: Visibility;
}

interface SeasonSnapshot extends ArchiveSnapshot {
    seasonName: string;
    status: string;
    visibility: Visibility;
    rating: number | null;
    comment: string | null;
    startDate: string | null;
    finishDate: string | null;
    isRewatching: boolean;
    language: string | null;
    subtitle: string | null;
    customAirDate: string | null;
    customPosterPath: string | null;
    customSeasonNumber: number | null;
    customPartNumber: number | null;
    startEpisodeNumber: number | null;
    endEpisodeNumber: number | null;
    tags: { id: number; name: string; isSpoiler?: boolean; isAdult?: boolean }[];
    sightings: (Sighting & { sightingId: number })[];
}

interface ArchiveEntry {
    id: number;
    snapshot: EpisodeSnapshot | SeasonSnapshot;
}

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-media-archive',
    standalone: true,
    imports: [SpoilerDirective, ButtonModule, DatePipe, RouterLink, TracklistStatusPipe],
    templateUrl: './archive.component.html',
})
export class ArchiveComponent implements OnInit {
    readonly access = inject(FeatureAccess);
    private readonly http = inject(HttpClient);
    readonly seasons = inject(ActivatedRoute).snapshot.data['archiveType'] === 'seasons';
    private readonly url = this.seasons ? '/api/archive/seasons' : '/api/archive/episodes';
    readonly title = this.seasons ? 'Staffelarchiv' : 'Episodenarchiv';

    readonly entries = signal<ArchiveEntry[] | null>(null);
    readonly error = signal('');
    readonly selected = signal<number | null>(null);
    readonly saving = signal(false);
    readonly seriesUrl = MEDIA_DETAILS_URLS.tvUrl;
    readonly visibility = { private: 'Privat', friends: 'Freunde', public: 'Öffentlich' };

    isSeason(snapshot: ArchiveEntry['snapshot']): snapshot is SeasonSnapshot {
        return 'sightings' in snapshot;
    }

    ngOnInit(): void {
        this.load();
    }

    load(): void {
        this.error.set('');
        this.http.get<ArchiveEntry[]>(this.url).subscribe({
            next: entries => this.entries.set(entries),
            error: () => this.error.set('Das Archiv konnte nicht geladen werden.'),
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
