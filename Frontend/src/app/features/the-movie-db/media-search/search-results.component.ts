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

import { FeatureAccess } from '../../../core/auth/feature-access';
import { ImageCoverComponent, ImageGuardDirective } from '../../../shared/image-guard';
import { HttpErrorResponse } from '@angular/common/http';
import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { SfwService } from '../../../core/settings/sfw.service';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, linkedSignal, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Dialog } from '@openng/optimus-ui/dialog';
import { Skeleton } from '@openng/optimus-ui/skeleton';
import { finalize, skip, takeUntil } from 'rxjs';
import { MEDIA_DETAILS_URLS, TMDB_IMAGE_URLS } from '../../../core/constants/urls.constants';
import { SettingsService } from '../../../core/settings/settings.service';
import { LanguageNamePipe } from '../../../shared/pipes/language-name/language-name.pipe';
import { TracklistStatusPipe } from '../../../shared/pipes/tracklist-status/tracklist-status.pipe';
import { SearchHit, SearchQuery, SearchType, SearchView } from './media-search.model';
import { MediaSearchService } from './media-search.service';

@Component({
    selector: 'app-search-results',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ImageCoverComponent, ImageGuardDirective, DecimalPipe, Dialog, LanguageNamePipe, NgTemplateOutlet, RouterLink, Skeleton, TracklistStatusPipe],
    templateUrl: './search-results.component.html',
    styleUrl: './search-results.component.css',
})
export class SearchResultsComponent {
    readonly access = inject(FeatureAccess);
    readonly query = input.required<SearchQuery>();
    readonly type = input.required<SearchType>();
    readonly view = input.required<SearchView>();
    readonly labels = { movie: 'Filme', tv: 'Serien', person: 'Personen', multi: 'Treffer' };
    readonly images = TMDB_IMAGE_URLS;
    private readonly sfw = inject(SfwService);
    private readonly settings = inject(SettingsService);
    private readonly service = inject(MediaSearchService);
    private readonly router = inject(Router);
    private readonly route = inject(ActivatedRoute);
    private readonly destroyRef = inject(DestroyRef);
    readonly page = rxResource({
        params: () => ({
            type: this.type(), query: this.query(),
            includeAdult: !this.sfw.restricted() && this.settings.includeAdult(),
            sfw: this.sfw.restricted(),
        }),
        stream: ({ params }) => this.service.search(params.type, params.query, params.includeAdult, params.sfw),
    });
    readonly selected = linkedSignal<readonly boolean[], SearchHit | null>({
        source: () => [this.settings.includeAdult(), this.sfw.restricted()],
        computation: () => null,
    });
    readonly opening = signal<number | null>(null);
    readonly failed = signal<{ id: number; message: string } | null>(null);

    get expired(): boolean {
        const error = this.page.error();
        return error instanceof HttpErrorResponse && error.status === 401;
    }

    open(id: number, type: SearchType = this.type()): void {
        if (type === 'multi' || !this.access.allowed('media.lookup')
            || !this.access.allowed(type === 'movie' ? 'media.movies' : 'media.series')) return;
        if (type === 'person' || this.opening()) return;
        this.opening.set(id);
        this.failed.set(null);
        this.service.resolveMediaId(type, id).pipe(
            takeUntil(this.route.queryParamMap.pipe(skip(1))),
            takeUntilDestroyed(this.destroyRef),
            finalize(() => this.opening.set(null)),
        ).subscribe({
            next: mediaId => void this.router.navigateByUrl('/' + MEDIA_DETAILS_URLS.detail(type, mediaId)),
            error: (error: unknown) => this.failed.set({
                id,
                message: error instanceof HttpErrorResponse && error.status === 401
                    ? 'Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.'
                    : 'Öffnen fehlgeschlagen. Bitte erneut versuchen.',
            }),
        });
    }
}
