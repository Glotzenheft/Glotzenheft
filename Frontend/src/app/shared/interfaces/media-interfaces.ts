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
export interface SeasonEpisode {
    id: number;
    tmdbEpisodeID: number;
    name: string;
    overview: string;
    episodeNumber: number;
    runtime: number;
    airDate: string;
    stillPath: string;
    createdAt: string;
    updatedAt: string | null;
}

export interface SeasonWithEpisodes {
    id: number;
    tmdbSeasonId: number;
    seasonNumber: number;
    name: string;
    overview: string;
    airDate: string;
    episodeCount: number;
    posterPath: string;
    episodes: SeasonEpisode[];
}

export interface MediaIDResponse {
    media_id: string;
}

export interface UpdateTracklistRequest {
    tracklist_id: number;
    tracklist_status?: string;
    tracklist_name?: string;
    tracklist_rating?: number | null;
    tracklist_start_date?: string | null;
    tracklist_finish_date?: string | null;
    is_rewatching?: boolean;
    comment?: string | null;
    custom_air_date?: string | null;
    language?: string | null;
    subtitle?: string | null;
    custom_poster_path?: string | null;
    start_episode_number?: number | null;
    end_episode_number?: number | null;
    custom_season_number?: number | null;
    custom_part_number?: number | null;
}
