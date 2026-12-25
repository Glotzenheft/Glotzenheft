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
use App\Enum\MediaType;
use App\Model\Request\Movie\MovieSearchRequestDto;
use App\Model\Request\Search\SearchRequestDto;
use App\Model\Request\TV\TvSearchRequestDto;
use App\Security\IsAuthenticated;
use App\Service\TMDB\Search\PersonalSearchService;
use App\Service\TMDB\Search\TMDBSearchService;
use App\TmdbApi\ApiException;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Attribute\MapQueryString;
use Symfony\Component\Routing\Attribute\Route;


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
    #[IsAuthenticated(optional: true)]
    #[Route('/api/search/multi', name: 'searchMultiEndpoint', methods: ['GET'])]
    public function searchMultiEndpoint(
        #[MapQueryString] SearchRequestDto $searchParams,
        ?User $user = null,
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
    #[IsAuthenticated(optional: true)]
    #[Route('/api/search/movie', name: 'searchMovieEndpoint', methods: ['GET'])]
    public function searchMovieEndpoint(#[MapQueryString] MovieSearchRequestDto $searchParams, ?User $user = null): JsonResponse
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
    #[IsAuthenticated(optional: true)]
    #[Route('/api/search/tv', name: 'searchTVEndpoint', methods: ['GET'])]
    public function searchTVEndpoint(#[MapQueryString] TvSearchRequestDto $searchParams, ?User $user = null): JsonResponse
    {
        return $this->json(
            $this->searchService->searchTV($searchParams, $user),
            headers: self::SEARCH_HEADERS,
        );
    }

    #[IsAuthenticated(optional: true)]
    #[Route('/api/search/person', name: 'searchPersonEndpoint', methods: ['GET'])]
    public function searchPersonEndpoint(#[MapQueryString] SearchRequestDto $params, ?User $user = null): JsonResponse
    {
        return $this->json($this->searchService->searchPerson($params, $user), headers: self::SEARCH_HEADERS);
    }

    #[IsAuthenticated]
    #[Route('/api/search/personal/movie', methods: ['GET'], stateless: true)]
    public function personalMovies(
        User $user,
        #[MapQueryString] MovieSearchRequestDto $params,
        PersonalSearchService $personalSearch,
    ): JsonResponse {
        $page = $this->searchService->searchMovie($params, $user);
        return $this->json($personalSearch->enrich($page, MediaType::Movie, $user), headers: self::SEARCH_HEADERS);
    }

    #[IsAuthenticated]
    #[Route('/api/search/personal/tv', methods: ['GET'], stateless: true)]
    public function personalSeries(
        User $user,
        #[MapQueryString] TvSearchRequestDto $params,
        PersonalSearchService $personalSearch,
    ): JsonResponse {
        $page = $this->searchService->searchTV($params, $user);
        return $this->json($personalSearch->enrich($page, MediaType::TV, $user), headers: self::SEARCH_HEADERS);
    }
}
