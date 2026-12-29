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

import { Component, input, signal } from '@angular/core';
import { httpResource } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Select } from '@openng/optimus-ui/select';
import { ROUTE_SEASON_DETAILS } from '../../../../../shared/variables/api-routes';
import { MediaDetailDataResponseDto } from '../../models/response/media-detail-data-response.dto';

interface SeasonInfo {
    name: string;
    overview: string | null;
    episodes: {name:string; overview:string | null}[];
}

@Component({
    selector:'app-season-info',
    imports:[FormsModule, Select],
    template:`
        <details class="glass-surface">
            <summary>Staffeldetails von TMDB</summary>
            <p-select ariaLabel="Staffel wählen" appendTo="body" placeholder="Staffel wählen"
                [options]="media().seasons" optionLabel="name" optionValue="seasonNumber"
                [showClear]="true" [ngModel]="number()" (ngModelChange)="number.set($event)" />
            @if (details.isLoading()) { <p role="status">Staffeldetails werden geladen …</p> }
            @else if (details.error()) {
                <p role="alert">Staffeldetails konnten nicht geladen werden.</p>
                <button class="action-tile" (click)="details.reload()">Erneut versuchen</button>
            } @else if (details.value(); as season) {
                <h3>{{season.name}}</h3>
                <p>{{season.overview || 'Keine Beschreibung verfügbar.'}}</p>
                @for (episode of season.episodes; track $index) {
                    <details><summary>{{episode.name}}</summary><p>{{episode.overview}}</p></details>
                }
            }
        </details>
    `,
    styles:`
        .glass-surface {margin:1rem 0;padding:.6rem 1rem}
        summary {padding:.6rem;cursor:pointer;border-radius:1rem}
        summary:is(:hover,:focus-visible) {background:var(--glass-hover)}
        p-select {width:min(100%,24rem);margin-block:.5rem}
    `,
})
export class SeasonInfoComponent {
    readonly media = input.required<MediaDetailDataResponseDto>();
    readonly number = signal<number|null>(null);
    readonly details = httpResource<SeasonInfo>(() => {
        const season = this.number();
        return season == null ? undefined : {
            url:ROUTE_SEASON_DETAILS, params:{tmdb_id:this.media().tmdbId, season_number:season},
        };
    });
}
