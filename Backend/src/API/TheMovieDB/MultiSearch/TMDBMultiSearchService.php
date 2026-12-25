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

namespace App\API\TheMovieDB\MultiSearch;

use Psr\Log\LoggerInterface;
use App\Entity\User;
use RuntimeException;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Contracts\HttpClient\Exception\ClientExceptionInterface;
use Symfony\Contracts\HttpClient\Exception\RedirectionExceptionInterface;
use Symfony\Contracts\HttpClient\Exception\ServerExceptionInterface;
use Symfony\Contracts\HttpClient\Exception\TransportExceptionInterface;
use Symfony\Contracts\HttpClient\HttpClientInterface;

readonly class TMDBMultiSearchService implements TMDBMultiSearchInterface
{
    public function __construct(
        #[Autowire('%env(TMDB_TOKEN)%')]
        private string $tmdbToken,
        #[Autowire('%env(TMDB_MULTI_SEARCH_URL)%')]
        private string $multiSearchUrl,
        private HttpClientInterface $httpClient,
        private LoggerInterface $logger
    ){}

    public function multiSearch(string $q, int $page = 1, $language = 'de-DE', ?User $user = null): array
    {
        try
        {
            $response = $this->httpClient->request('GET', $this->multiSearchUrl, [
                'query' => [
                    'query' => $q,
                    'page' => $page,
                    'language' => $language,
                    'include_adult' => $user?->isSfwMode() ? 'false' : 'true'
                ],
                'headers' => [
                    'Authorization' => 'Bearer ' . $this->tmdbToken,
                ],
            ]);

            $decodedResponse = json_decode($response->getContent(), true);

            if (!isset($decodedResponse['results']))
            {
                throw new RuntimeException('Unerwartetes API-Antwortformat.');
            }

            if ($user?->isSfwMode()) {
                $visible = static fn(array $item): bool => empty($item['adult']);
                $decodedResponse['results'] = array_values(array_filter($decodedResponse['results'], $visible));
                foreach ($decodedResponse['results'] as $index => $item) {
                    if (isset($item['known_for'])) {
                        $decodedResponse['results'][$index]['known_for'] = array_values(array_filter($item['known_for'], $visible));
                    }
                }
            }

            return $decodedResponse;
        }
        catch (TransportExceptionInterface|ClientExceptionInterface|RedirectionExceptionInterface|ServerExceptionInterface $e)
        {
            $this->logger->error('Exception occured while multi-search service: ' . $e->getMessage());
            return [];
        }
    }
}