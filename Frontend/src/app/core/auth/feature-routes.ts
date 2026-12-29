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

import { MEDIA_DETAILS_URLS, MEDIA_SEARCH_URL, TMDB_SIDEBAR_URLS, TRACKLIST_TAG_URLS } from '../constants/urls.constants';

const lists = '/' + TMDB_SIDEBAR_URLS.tracklists;
const tags = '/' + TRACKLIST_TAG_URLS.overview;
const templates = '/' + TRACKLIST_TAG_URLS.templates;
const search = '/' + MEDIA_SEARCH_URL;
const series = '/' + MEDIA_DETAILS_URLS.detail('tv', ':mediaId');
const movie = '/' + MEDIA_DETAILS_URLS.detail('movie', ':mediaId');
const activities = '/' + TMDB_SIDEBAR_URLS.activities;
const analysis = '/' + TMDB_SIDEBAR_URLS.analytics;
const detail = '/' + MEDIA_DETAILS_URLS.detail(':mediaType', ':mediaId');

// Detail pages require a selection first. Never navigate with an invented ID.
function page(route: string, entry = route) { return {route, entry}; }
const routes = {
    'tracklists.read': page(lists),
    'tracklists.search': page(lists),
    'tracklists.filters': page(lists),
    'tracklists.create': page(detail + '/tracklists', search),
    'tracklists.update': page(lists),
    'tracklists.delete': page(lists),
    'episodes.manage': page(series + '/tracklists', lists),
    'episodes.bulk': page(series + '/tracklists', lists),
    'episodes.archive': page(activities + '/archive'),
    'episodes.dismiss': page(activities + '/archive'),
    'tags.read': page(tags),
    'tags.create': page(tags),
    'tags.update': page(tags),
    'tags.delete': page(tags),
    'tags.assign': page(lists),
    'tags.bulk': page(tags + '/:tagId/tracklists', tags),
    'tags.templates': page(templates),
    'tags.manage_templates': page(templates),
    'tags.statistics': page(tags + '/:tagId', tags),
    'activities.watch': page(activities + '/watched'),
    'activities.tracklists': page(activities + '/tracklists'),
    'activities.tags': page(tags + '/:tagId/activities', tags),
    'activities.media': page(detail + '/activities', search),
    'media.lookup': page(search),
    'media.movies': page(movie, search + '?type=movie'),
    'media.series': page(series, search + '?type=tv'),
    'media.season': page(series, search + '?type=tv'),
    'media.movie_recommendations': page(movie + '/recommendations', search + '?type=movie'),
    'media.series_recommendations': page(series + '/recommendations', search + '?type=tv'),
    'search.multi': page(search + '?type=multi'),
    'search.movies': page(search + '?type=movie'),
    'search.series': page(search + '?type=tv'),
    'search.personal_movies': page(search + '?type=movie'),
    'search.personal_series': page(search + '?type=tv'),
    'search.people': page(search + '?type=person'),
    'statistics.watch_time_per_day': page(analysis),
    'statistics.user_ratings': page(analysis),
};

export type FeatureKey = keyof typeof routes;
export function featurePage(key: string) {
    return Object.hasOwn(routes, key) ? routes[key as FeatureKey] : undefined;
}
