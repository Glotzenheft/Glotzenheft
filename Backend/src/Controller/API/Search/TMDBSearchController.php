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

namespace App\Controller\API\Search;

use App\Entity\User;
use App\Enum\Feature\SearchFeature;
use App\Enum\MediaType;
use App\Model\Request\Movie\MovieSearchRequestDto;
use App\Model\Request\Search\SearchRequestDto;
use App\Model\Request\TV\TvSearchRequestDto;
use App\Service\TMDB\Search\PersonalSearchService;
use App\Service\TMDB\Search\TMDBSearchService;
use App\TmdbApi\ApiException;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Attribute\MapQueryString;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;
use Symfony\Component\Security\Http\Attribute\IsGranted;


final class TMDBSearchController extends AbstractController
{
    private const array SEARCH_HEADERS = ['Cache-Control' => 'private, no-store'];

    public function __construct(
        private readonly TMDBSearchService $searchService
    ){}

    /**
     * @param SearchRequestDto $searchParams
     * @return JsonResponse
     * @throws ApiException
     */
    #[Route('/api/search/multi', name: 'searchMultiEndpoint', methods: ['GET'])]
    #[IsGranted(SearchFeature::MULTI->value, statusCode: 403)]
    public function searchMultiEndpoint(
        #[MapQueryString] SearchRequestDto $searchParams,
        #[CurrentUser] ?User $user = null,
    ): JsonResponse
    {
        return $this->json(
            $this->searchService->searchMulti($searchParams, $user),
            headers: self::SEARCH_HEADERS,
        );
    }

    /**
     * @param MovieSearchRequestDto $searchParams
     * @return JsonResponse
     * @throws ApiException
     */
    #[Route('/api/search/movie', name: 'searchMovieEndpoint', methods: ['GET'])]
    #[IsGranted(SearchFeature::MOVIES->value, statusCode: 403)]
    public function searchMovieEndpoint(#[MapQueryString] MovieSearchRequestDto $searchParams, #[CurrentUser] ?User $user = null): JsonResponse
    {
        return $this->json(
            $this->searchService->searchMovie($searchParams, $user),
            headers: self::SEARCH_HEADERS,
        );
    }

    /**
     * @param TvSearchRequestDto $searchParams
     * @return JsonResponse
     * @throws ApiException
     */
    #[Route('/api/search/tv', name: 'searchTVEndpoint', methods: ['GET'])]
    #[IsGranted(SearchFeature::SERIES->value, statusCode: 403)]
    public function searchTVEndpoint(#[MapQueryString] TvSearchRequestDto $searchParams, #[CurrentUser] ?User $user = null): JsonResponse
    {
        return $this->json(
            $this->searchService->searchTV($searchParams, $user),
            headers: self::SEARCH_HEADERS,
        );
    }

    #[Route('/api/search/person', name: 'searchPersonEndpoint', methods: ['GET'])]
    #[IsGranted(SearchFeature::PEOPLE->value, statusCode: 403)]
    public function searchPersonEndpoint(#[MapQueryString] SearchRequestDto $params, #[CurrentUser] ?User $user = null): JsonResponse
    {
        return $this->json($this->searchService->searchPerson($params, $user), headers: self::SEARCH_HEADERS);
    }

    #[Route('/api/search/personal/movie', methods: ['GET'])]
    #[IsGranted(SearchFeature::PERSONAL_MOVIES->value)]
    public function personalMovies(
        #[CurrentUser] User $user,
        #[MapQueryString] MovieSearchRequestDto $params,
        PersonalSearchService $personalSearch,
    ): JsonResponse {
        $page = $this->searchService->searchMovie($params, $user);
        return $this->json($personalSearch->enrich($page, MediaType::Movie, $user), headers: self::SEARCH_HEADERS);
    }

    #[Route('/api/search/personal/tv', methods: ['GET'])]
    #[IsGranted(SearchFeature::PERSONAL_SERIES->value)]
    public function personalSeries(
        #[CurrentUser] User $user,
        #[MapQueryString] TvSearchRequestDto $params,
        PersonalSearchService $personalSearch,
    ): JsonResponse {
        $page = $this->searchService->searchTV($params, $user);
        return $this->json($personalSearch->enrich($page, MediaType::TV, $user), headers: self::SEARCH_HEADERS);
    }
}
