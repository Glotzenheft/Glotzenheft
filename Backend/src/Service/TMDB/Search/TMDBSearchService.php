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

namespace App\Service\TMDB\Search;

use App\Entity\User;
use App\Model\Request\Movie\MovieSearchRequestDto;
use App\Model\Request\Search\SearchRequestDto;
use App\Model\Request\TV\TvSearchRequestDto;
use App\TmdbApi\Api\SearchApi;
use App\TmdbApi\ApiException;
use App\TmdbApi\Model\SearchMovie200Response;
use App\TmdbApi\Model\SearchMulti200Response;
use App\TmdbApi\Model\SearchPerson200Response;
use App\TmdbApi\Model\SearchTv200Response;

readonly class TMDBSearchService
{
    public function __construct(
        private SearchApi $searchApi,
    ){}

    /**
     * @param SearchRequestDto $params
     * @return SearchMulti200Response
     * @throws ApiException
     */
    public function searchMulti(SearchRequestDto $params, ?User $user = null): SearchMulti200Response
    {
        $page = $this->searchApi->searchMulti(
            query: $params->q,
            include_adult: $params->includeAdult && !$user?->isSfwMode(),
            language: $params->language,
            page: $params->page,
        );
        if ($user?->isSfwMode()) {
            $this->filterResults($page);
        }
        return $page;
    }

    /**
     * @param MovieSearchRequestDto $params
     * @return SearchMovie200Response
     * @throws ApiException
     */
    public function searchMovie(MovieSearchRequestDto $params, ?User $user = null): SearchMovie200Response
    {
        $page = $this->searchApi->searchMovie(
            query: $params->q,
            include_adult: $params->includeAdult && !$user?->isSfwMode(),
            language: $params->language,
            primary_release_year: $params->primaryReleaseYear,
            page: $params->page,
            region: $params->region,
            year: $params->year
        );
        if ($user?->isSfwMode()) {
            $this->filterResults($page);
        }
        return $page;
    }

    /**
     * @param TvSearchRequestDto $params
     * @return SearchTv200Response
     * @throws ApiException
     */
    public function searchTV(TvSearchRequestDto $params, ?User $user = null): SearchTV200Response
    {
        $page = $this->searchApi->searchTV(
            query: $params->q,
            first_air_date_year: $params->firstAirDateYear,
            include_adult: $params->includeAdult && !$user?->isSfwMode(),
            language: $params->language,
            page: $params->page,
            year: $params->year,
        );
        if ($user?->isSfwMode()) {
            $this->filterResults($page);
        }
        return $page;
    }

    public function searchPerson(SearchRequestDto $params, ?User $user = null): SearchPerson200Response
    {
        $page = $this->searchApi->searchPerson(
            query: $params->q,
            include_adult: $params->includeAdult && !$user?->isSfwMode(),
            language: $params->language,
            page: $params->page,
        );
        if ($user?->isSfwMode()) {
            $this->filterResults($page);
        }
        return $page;
    }

    private function filterResults(
        SearchMovie200Response|SearchTv200Response|SearchMulti200Response|SearchPerson200Response $page,
    ): void {
        // TMDB supplies the pagination totals for include_adult=false.
        $visible = static fn($result): bool => !$result->getAdult();
        $items = array_values(array_filter($page->getResults() ?? [], $visible));
        if ($page instanceof SearchPerson200Response) {
            foreach ($items as $person) {
                $person->setKnownFor(array_values(array_filter($person->getKnownFor() ?? [], $visible)));
            }
        }
        $page->setResults($items);
    }
}
