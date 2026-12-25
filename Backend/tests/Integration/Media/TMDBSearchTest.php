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

namespace App\Tests\Integration\Media;

use App\TmdbApi\Api\SearchApi;
use GuzzleHttp\Client;
use GuzzleHttp\Handler\MockHandler;
use GuzzleHttp\Psr7\Response;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class TMDBSearchTest extends WebTestCase
{
    public static function searches(): iterable
    {
        $cases = [
            'movies' => ['movie', ['primary_release_year' => '2024'], ['title' => 'Solaris', 'poster_path' => null, 'release_date' => '2024-01-01']],
            'tv' => ['tv', ['first_air_date_year' => '2024'], ['name' => 'Solaris', 'first_air_date' => '2024-01-01']],
            'people' => ['person', [], ['name' => 'Alex', 'profile_path' => '/pic.jpg', 'known_for' => [['id' => 1, 'title' => 'Solaris', 'media_type' => 'movie']]]],
            'multi' => ['multi', [], ['name' => 'Solaris', 'media_type' => 'tv']],
        ];
        foreach ($cases as $name => $case) {
            yield $name.' with adult content' => [...$case, true];
            yield $name.' without adult content' => [...$case, false];
        }
    }

    /** @dataProvider searches */
    public function testSearch(string $type, array $filters, array $item, bool $includeAdult): void
    {
        $browser = self::createClient();
        $body = ['page' => 2, 'total_pages' => 3, 'total_results' => 50, 'results' => [['id' => 42] + $item]];
        $handler = new MockHandler([new Response(200, ['Content-Type' => 'application/json'], json_encode($body, JSON_THROW_ON_ERROR))]);
        self::getContainer()->set(SearchApi::class, new SearchApi(new Client(['handler' => $handler])));
        $browser->request('GET', '/api/search/'.$type, ['q' => 'A & B', 'page' => '2', 'include_adult' => $includeAdult ? 'true' : 'false', 'language' => 'de-DE'] + $filters);
        self::assertResponseIsSuccessful();
        $uri = $handler->getLastRequest()->getUri();
        self::assertStringEndsWith('/search/'.$type, $uri->getPath());
        parse_str($uri->getQuery(), $params);
        self::assertSame('A & B', $params['query']);
        self::assertSame('de-DE', $params['language']);
        self::assertSame('2', $params['page']);
        self::assertSame($includeAdult, filter_var($params['include_adult'], FILTER_VALIDATE_BOOL, FILTER_NULL_ON_FAILURE));
        foreach ($filters as $key => $value) {
            self::assertSame($value, $params[$key]);
        }
        $data = json_decode($browser->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);
        self::assertSame(50, $data['total_results']);
        self::assertSame(3, $data['total_pages']);
        foreach ($item as $key => $value) {
            if ($key === 'known_for') {
                self::assertSame('Solaris', $data['results'][0][$key][0]['title']);
            } else {
                self::assertSame($value, $data['results'][0][$key] ?? null);
            }
        }
    }

    public function testPersonalSearchRequiresAuthentication(): void
    {
        $browser = self::createClient();
        foreach (['movie', 'tv'] as $type) {
            $browser->request('GET', '/api/search/personal/'.$type, ['q' => 'Solaris']);
            self::assertResponseStatusCodeSame(401);
        }
    }

    public function testInvalidPersonPageDoesNotReachTmdb(): void
    {
        $browser = self::createClient();
        $handler = new MockHandler();
        self::getContainer()->set(SearchApi::class, new SearchApi(new Client(['handler' => $handler])));
        $browser->request('GET', '/api/search/person', ['q' => 'Solaris', 'page' => '0']);

        self::assertResponseStatusCodeSame(422);
        self::assertNull($handler->getLastRequest());
    }
}
