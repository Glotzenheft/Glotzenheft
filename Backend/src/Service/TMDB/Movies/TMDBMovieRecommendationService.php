<?php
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

declare(strict_types=1);

namespace App\Service\TMDB\Movies;

use App\Entity\User;
use App\Model\Request\Recommendation\MovieRecommendationDto;
use App\TmdbApi\Api\RecommendationApi;
use App\TmdbApi\ApiException;
use App\TmdbApi\Model\MovieRecommendations200Response;

readonly class TMDBMovieRecommendationService
{
    public function __construct(
        private RecommendationApi $recommendationApi,
    ){}

    /**
     * @param MovieRecommendationDto $params
     * @return MovieRecommendations200Response
     * @throws ApiException
     */
    public function getMovieRecommendations(MovieRecommendationDto $params, User $user): MovieRecommendations200Response
    {
        $page = $this->recommendationApi->movieRecommendations(
            movie_id: $params->tmdbMovieId,
            language: $params->language,
            page: $params->page,
        );
        if ($user->isSfwMode()) {
            $page->setResults(array_values(array_filter(
                $page->getResults() ?? [], static fn($item) => !$item->getAdult()
            )));
        }
        return $page;
    }
}