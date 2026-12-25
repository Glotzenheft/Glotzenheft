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

namespace App\Tests\Integration;

use App\Entity\Media;
use App\Entity\Tracklist;
use App\Entity\TracklistTag;
use App\Entity\User;
use App\Enum\MediaType;
use App\Enum\SecurityQuestions;
use App\Enum\TracklistStatus;
use App\Enum\TracklistTagType;
use App\Service\WatchActivity\WatchActivitySynchronizer;
use App\TmdbApi\Api\RecommendationApi;
use App\TmdbApi\Api\SearchApi;
use DateTimeImmutable;
use GuzzleHttp\Client;
use GuzzleHttp\Handler\MockHandler;
use GuzzleHttp\Psr7\Response;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

final class SfwSettingsTest extends WebTestCase
{
    private const string URL = '/api/user/settings/sfw';

    private KernelBrowser $client;
    private EntityManagerInterface $em;
    private User $owner;

    protected function setUp(): void
    {
        $this->client = self::createClient();
        $this->client->disableReboot();
        $this->em = self::getContainer()->get(EntityManagerInterface::class);
        $this->em->beginTransaction();
        $this->owner = $this->newUser();
        $this->owner->setPassword(self::getContainer()->get(UserPasswordHasherInterface::class)
            ->hashPassword($this->owner, 'test-password'));
        $this->em->flush();
    }

    protected function tearDown(): void
    {
        if (isset($this->em) && $this->em->getConnection()->isTransactionActive()) {
            $this->em->rollback();
        }
        parent::tearDown();
    }

    private function newUser(): User
    {
        $user = (new User())->setUsername(uniqid('act-'))->setPassword('unused')
            ->setSecurityQuestion(SecurityQuestions::PET_COLOR)->setSecurityAnswer('unused')
            ->setTermsAccepted(true)->setTermsAcceptedAt(new DateTimeImmutable());
        $this->em->persist($user);
        return $user;
    }

    private function login(): void
    {
        $this->client->jsonRequest('POST', '/api/login', [
            'username' => $this->owner->getUsername(), 'password' => 'test-password',
        ]);
        self::assertResponseIsSuccessful();
        $token = json_decode($this->client->getResponse()->getContent(), true)['token'];
        $this->client->setServerParameter('HTTP_AUTHORIZATION', 'Bearer '.$token);
    }

    /** @return array<string, mixed> */
    private function get(string $url): array
    {
        $this->client->request('GET', $url);
        self::assertResponseIsSuccessful();
        return json_decode($this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);
    }

    private function enable(bool $enabled): void
    {
        $this->client->jsonRequest('PUT', self::URL, ['sfwMode' => $enabled]);
        self::assertResponseIsSuccessful();
        $this->em->clear();
        self::assertSame(['sfwMode' => $enabled], $this->get(self::URL));
    }

    public function testAccountIsolationAndValidation(): void
    {
        $this->client->request('GET', self::URL);
        self::assertResponseStatusCodeSame(401);
        $this->client->jsonRequest('PUT', self::URL, ['sfwMode' => true]);
        self::assertResponseStatusCodeSame(401);
        $other = $this->newUser();
        $this->em->flush();
        $this->login();
        self::assertSame(['sfwMode' => false], $this->get(self::URL));
        foreach ([[], ['sfwMode' => null], ['sfwMode' => 'false']] as $invalid) {
            $this->client->jsonRequest('PUT', self::URL, $invalid);
            self::assertResponseStatusCodeSame(422);
        }
        $this->enable(true);
        self::assertFalse($this->em->find(User::class, $other->getId())->isSfwMode());
        $this->enable(false);
    }

    public function testVisibilityBeforePaginationAndCounting(): void
    {
        $tags = [];
        foreach ([false, true] as $adult) {
            $name = $adult ? 'Hidden' : 'Visible';
            $tag = (new TracklistTag())->setUser($this->owner)->setTracklistTagType(TracklistTagType::OTHER)
                ->setTagName($name)->setSlug($name)->setIsSpoiler(false)->setIsAdult($adult);
            $this->em->persist($tag);
            $tags[] = $tag;
        }
        foreach ([false, true] as $adult) {
            $name = $adult ? 'Hidden' : 'Visible';
            $movie = (new Media())->setName($name)->setAdult($adult)->setOriginalName($name)->setDescription('')
                ->setType(MediaType::Movie)->setTmdbID(random_int(1000000000, 2000000000))->setRuntime(90);
            $list = (new Tracklist())->setUser($this->owner)->setMedia($movie)->setTracklistName($name)
                ->setStatus(TracklistStatus::COMPLETED)->setFinishDate(new DateTimeImmutable('2026-03-29 12:00:00'))
                ->setIsRewatching(false)->addTracklistTag($tags[0])->addTracklistTag($tags[1]);
            $this->em->persist($movie);
            $this->em->persist($list);
            self::getContainer()->get(WatchActivitySynchronizer::class)->flush($list);
        }
        $this->login();
        $this->enable(true);
        $page = $this->get('/api/tracklists/overview?sortBy=tagCount&features[]=tags');
        self::assertSame(1, $page['total']);
        self::assertSame(1, $page['filtered']);
        self::assertSame(['Visible'], array_column($page['items'][0]['tags'], 'tagName'));
        self::assertSame(1, $page['items'][0]['tags'][0]['tracklistCounter']);
        foreach (['adult', 'multipleTags'] as $feature) {
            $page = $this->get('/api/tracklists/overview?features[]='.$feature);
            self::assertSame(1, $page['total']);
            self::assertSame(0, $page['filtered']);
        }
        self::assertCount(1, $this->get('/api/tracklists'));
        self::assertSame(0, $this->get('/api/tracklists/search?q=Hidden')['total_results']);
        self::assertSame(1, $this->get('/api/statistic/user-ratings')['no_rating']);
        $this->client->request('GET', '/api/media?media_type=movie&tmdb_id='.$movie->getTmdbID());
        self::assertResponseStatusCodeSame(404);
        self::assertSame(1, $this->get('/api/activities/tracklists')['total_results']);
        self::assertSame(90, $this->get('/api/activities/watch')['days'][0]['minutes']);
        self::assertSame(1, $this->get('/api/tags/overview')['total']);
        self::assertSame(1, $this->get('/api/tags/'.$tags[0]->getId().'/tracklists')['tracklistCounter']);
        foreach (['/api/tags/'.$tags[1]->getId(), '/api/tracklists/'.$list->getId(), '/api/movie?media_id='.$movie->getId()] as $url) {
            $this->client->request('GET', $url);
            self::assertResponseStatusCodeSame(404, $url);
        }
        $this->enable(false);
        self::assertSame(2, $this->get('/api/tracklists/overview')['total']);
        self::assertSame(180, $this->get('/api/activities/watch')['days'][0]['minutes']);
        self::assertSame(2, $this->get('/api/tags/overview')['total']);
    }

    public function testArchivesUseSeriesVisibilityAndFilterSnapshotTags(): void
    {
        foreach ([true, false] as $adult) {
            $series = (new Media())->setName('Series')->setAdult($adult)->setOriginalName('Series')->setDescription('')
                ->setType(MediaType::TV)->setTmdbID(random_int(1000000000, 2000000000));
            $this->em->persist($series);
            $this->em->flush();
            if ($adult) {
                $hidden = $series->getTmdbID();
            }
            $this->em->getConnection()->insert('archived_season', [
                'user_id' => $this->owner->getId(),
                'source_tracklist_id' => random_int(1000000000, 2000000000),
                'archived_at' => '2026-03-10 22:00:00',
                'snapshot' => json_encode(['seriesId' => $series->getId(), 'tags' => [
                    ['isAdult' => true], ['isAdult' => false],
                ]], JSON_THROW_ON_ERROR),
            ]);
        }
        $this->login();
        $this->enable(true);
        $this->client->request('GET', '/api/tv/season?tmdb_id='.$hidden.'&season_number=1');
        self::assertResponseStatusCodeSame(404);
        $entries = $this->get('/api/archive/seasons');
        self::assertCount(1, $entries);
        self::assertSame([['isAdult' => false]], $entries[0]['snapshot']['tags']);
        $this->enable(false);
        self::assertCount(2, $this->get('/api/archive/seasons'));
    }

    public function testRecommendationsExcludeMarkedResults(): void
    {
        $handler = new MockHandler();
        self::getContainer()->set(RecommendationApi::class, new RecommendationApi(new Client(['handler' => $handler])));
        $this->login();
        $this->enable(true);
        foreach (['movie' => 'tmdb_movie_id', 'tv' => 'tmdb_series_id'] as $type => $key) {
            $handler->append(new Response(200, ['Content-Type' => 'application/json'], json_encode([
                'page' => 1, 'total_pages' => 1, 'total_results' => 2,
                'results' => [['id' => 7, 'adult' => true], ['id' => 8, 'adult' => false]],
            ], JSON_THROW_ON_ERROR)));
            $data = $this->get('/api/'.$type.'/recommendations?'.$key.'=42');
            self::assertSame([8], array_column($data['recommendations'], 'id'));
        }
    }

    public function testAuthenticatedSearchOverridesExplicitAdultRequest(): void
    {
        $body = json_encode(['page' => 1, 'total_pages' => 1, 'total_results' => 1, 'results' => [
            ['id' => 7, 'adult' => true, 'name' => 'Hidden', 'title' => 'Hidden'],
            ['id' => 8, 'adult' => false, 'name' => 'Visible', 'title' => 'Visible',
                'known_for' => [['id' => 9, 'adult' => true, 'title' => 'Hidden']]],
        ]], JSON_THROW_ON_ERROR);
        $handler = new MockHandler();
        self::getContainer()->set(SearchApi::class, new SearchApi(new Client(['handler' => $handler])));
        $this->login();
        $this->enable(true);
        foreach (['personal/movie', 'personal/tv', 'person', 'multi'] as $type) {
            $handler->append(new Response(200, ['Content-Type' => 'application/json'], $body));
            $data = $this->get('/api/search/'.$type.'?q=test&include_adult=true');
            parse_str($handler->getLastRequest()->getUri()->getQuery(), $params);
            self::assertFalse(filter_var($params['include_adult'], FILTER_VALIDATE_BOOL, FILTER_NULL_ON_FAILURE));
            self::assertSame([8], array_column($data['results'], 'id'));
            self::assertStringNotContainsString('Hidden', json_encode($data, JSON_THROW_ON_ERROR));
        }
    }
}
