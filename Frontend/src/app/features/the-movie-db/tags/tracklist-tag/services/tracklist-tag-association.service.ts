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

import { FeatureAccess } from '../../../../../core/auth/feature-access';
import {inject, Injectable} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {concat, Observable} from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class TracklistTagAssociationService {
    readonly access = inject(FeatureAccess);
    private readonly http = inject(HttpClient);
    private readonly baseUrl = '/api';

    addTagToTracklist(tracklistId: number, tagId: number): Observable<void> {
        return this.http.post<void>(`${this.baseUrl}/tracklists/${tracklistId}/tags/${tagId}`, null);
    }

    addTracklistToTag(tagId: number, tracklistId: number): Observable<void> {
        return this.http.post<void>(`${this.baseUrl}/tags/${tagId}/tracklists/${tracklistId}`, null);
    }

    addTagsToTracklist(tracklistId: number, tagIds: number[]): Observable<void> {
        if (!this.access.allowed('tags.bulk') && tagIds.length === 1) {
            return this.addTagToTracklist(tracklistId, tagIds[0]);
        }
        return this.http.post<void>(`${this.baseUrl}/tracklists/${tracklistId}/tags`, {
            tracklist_tag_ids: tagIds
        });
    }

    addTracklistsToTag(tagId: number, tracklistIds: number[]): Observable<void> {
        if (!this.access.allowed('tags.bulk') && tracklistIds.length === 1) {
            return this.addTracklistToTag(tagId, tracklistIds[0]);
        }
        return this.http.post<void>(`${this.baseUrl}/tags/${tagId}/tracklists`, {
            tracklist_ids: tracklistIds
        });
    }

    updateTracklistsForTag(tagId: number, changes: TagChanges): Observable<void> {
        const requests: Observable<void>[] = [];
        if (changes.added.length) requests.push(this.addTracklistsToTag(tagId, changes.added));
        if (changes.removed.length) requests.push(this.removeTracklistsFromTag(tagId, changes.removed));
        return concat(...requests);
    }

    removeTagFromTracklist(tracklistId: number, tagId: number): Observable<void> {
        return this.http.delete<void>(`${this.baseUrl}/tracklists/${tracklistId}/tags/${tagId}`);
    }

    removeTracklistFromTag(tagId: number, tracklistId: number): Observable<void> {
        return this.http.delete<void>(`${this.baseUrl}/tags/${tagId}/tracklists/${tracklistId}`);
    }

    removeTracklistsFromTag(tagId: number, tracklistIds: number[]): Observable<void> {
        if (!this.access.allowed('tags.bulk') && tracklistIds.length === 1) {
            return this.removeTracklistFromTag(tagId, tracklistIds[0]);
        }
        return this.http.delete<void>(`${this.baseUrl}/tags/${tagId}/tracklists`, {
            body: { tracklist_ids: tracklistIds }
        });
    }

    removeTagsFromTracklist(tracklistId: number, tagIds: number[]): Observable<void> {
        if (!this.access.allowed('tags.bulk') && tagIds.length === 1) {
            return this.removeTagFromTracklist(tracklistId, tagIds[0]);
        }
        return this.http.delete<void>(`${this.baseUrl}/tracklists/${tracklistId}/tags`, {
            body: { tracklist_tag_ids: tagIds }
        });
    }
}

export interface TagChanges {
    added: number[];
    removed: number[];
}

export function applyTagChanges(service: TracklistTagAssociationService, id: number, changes: TagChanges): Observable<void> {
    const requests: Observable<void>[] = [];
    if (changes.added.length) requests.push(service.addTagsToTracklist(id, changes.added));
    if (changes.removed.length) requests.push(service.removeTagsFromTracklist(id, changes.removed));
    return concat(...requests);
}
