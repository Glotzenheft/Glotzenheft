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

use App\Entity\Episode;
use App\Entity\Media;
use App\Entity\Season;
use App\Entity\TMDBGenre;
use App\Entity\Tracklist;
use App\Entity\TracklistEpisode;
use App\Entity\TracklistSeason;
use App\Entity\TracklistTag;
use App\Entity\User;
use App\Enum\MediaType;
use App\Enum\TracklistStatus;
use App\Enum\TracklistTagType;
use App\Enum\WatchActivityVisibility;
use App\Message\Media\ArchiveConfirmedEpisode;
use App\Message\Media\ArchiveConfirmedSeason;
use App\Message\Media\VerifyMissingTmdbItem;
use App\Model\Request\Movie\MovieDetailDto;
use App\Model\Request\TV\TVSeriesDetailDto;
use App\Model\Response\Media\MediaResponseDto;
use App\Service\WatchActivity\WatchActivitySynchronizer;
use App\Service\TMDB\Movies\MovieDetailService;
use App\Service\TMDB\TVSeries\TVSeriesDetailService;
use App\Service\TMDB\TVSeries\TVSeriesSeasonService;
use App\TmdbApi\Api\SearchApi;
use App\TmdbApi\Api\TVApi;
use App\TmdbApi\Model\ExternalIdsModel;
use App\TmdbApi\Model\TvSeasonDetails200Response;
use App\TmdbApi\Model\TvSeasonDetails200ResponseEpisodesInner;
use App\TmdbApi\Model\TvSeriesDetails200Response;
use App\TmdbApi\Model\TvSeriesDetails200ResponseSeasonsInner;
use DateTimeImmutable;
use Doctrine\ORM\EntityManagerInterface;
use GuzzleHttp\Client;
use GuzzleHttp\Handler\MockHandler;
use GuzzleHttp\HandlerStack;
use GuzzleHttp\Psr7\Response;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use App\Tests\Integration\BrowserSessionFixture;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;
use Symfony\Component\Messenger\Exception\HandlerFailedException;
use Symfony\Component\Messenger\MessageBusInterface;
use Symfony\Component\Messenger\Stamp\ReceivedStamp;

final class MediaDetailLookupTest extends KernelTestCase
{
    private EntityManagerInterface $entityManager;
    private User $user;
    private Media $movie;
    private Media $series;
    private int $tmdbId;

    protected function setUp(): void
    {
        $this->entityManager = MediaDetailLookupTest::getContainer()->get(EntityManagerInterface::class);
        $this->entityManager->beginTransaction();

        $this->user = (new User())
            ->setUsername(uniqid('media-lookup-'))
            ->setPassword('unused')
            ->setTermsAccepted(true)
            ->setTermsAcceptedAt(new DateTimeImmutable());
        $this->entityManager->persist($this->user);

        $this->tmdbId = random_int(1_000_000_000, 2_000_000_000);
        $this->movie = $this->createMedia(MediaType::Movie);
        $this->series = $this->createMedia(MediaType::TV);
        $this->entityManager->flush();
    }

    protected function tearDown(): void
    {
        if (isset($this->entityManager) && $this->entityManager->getConnection()->isTransactionActive()) {
            $this->entityManager->rollback();
        }
        parent::tearDown();
    }

    public function testPersonalSearchSeparatesUsersTypesAndTracklistProgress(): void
    {
        $tmdb = $this->mockTmdb();
        $this->refreshSeries($tmdb, [['id' => 42, 'season_number' => 1]], [
            'id' => 42, 'season_number' => 1, 'episodes' => [['id' => 81, 'episode_number' => 1, 'name' => 'Pilot']],
        ]);
        $season = $this->series->getSeasons()->first();
        $other = (new User())->setUsername(uniqid('search-'))->setPassword('unused')
            ->setTermsAccepted(true)->setTermsAcceptedAt(new DateTimeImmutable());
        $this->entityManager->persist($other);
        $this->user->setPassword(self::getContainer()->get(UserPasswordHasherInterface::class)
            ->hashPassword($this->user, 'test-password'));
        $this->entityManager->persist((new TMDBGenre())->setTmdbGenreID($this->tmdbId)->setName('Drama'));
        $this->plannedTracklist($season)->setUser($other)->setTracklistName('Privat');
        $first = $this->plannedTracklist($season)->setTracklistName('Erste Sichtung')->setStatus(TracklistStatus::COMPLETED);
        $first->getTracklistSeason()->addTracklistEpisode((new TracklistEpisode())->setEpisode($season->getEpisodes()->first()));
        $this->plannedTracklist($season)->setTracklistName('Rewatch');
        $this->entityManager->persist((new Tracklist())->setUser($this->user)->setMedia($this->movie)
            ->setTracklistName('Film')->setStatus(TracklistStatus::WATCHING)->setIsRewatching(false));
        $this->entityManager->flush();

        $cookies = $this->loginForUser($this->user);
        $handler = new MockHandler();
        self::getContainer()->set(SearchApi::class, new SearchApi(new Client(['handler' => $handler])));
        foreach (['movie', 'tv'] as $type) {
            $handler->append($this->tmdbJson(['page' => 1, 'total_pages' => 1, 'total_results' => 2, 'results' => [
                ['id' => $this->tmdbId, 'genre_ids' => [$this->tmdbId, -1]],
                ['id' => 1, 'genre_ids' => []],
            ]]));
            $response = self::getContainer()->get('http_kernel')->handle(BrowserSessionFixture::request($cookies, '/api/search/personal/'.$type.'?q=test'));
            self::assertSame(200, $response->getStatusCode(), substr($response->getContent(), 0, 500));
            self::assertTrue($response->headers->hasCacheControlDirective('no-store'));
            [$hit, $otherHit] = json_decode($response->getContent(), true, flags: JSON_THROW_ON_ERROR)['results'];
            self::assertSame(['Drama'], $hit['genres']);
            self::assertSame([], $otherHit['genres']);
            self::assertSame([], $otherHit['tracklists']);
            $lists = $hit['tracklists'];
            if ($type === 'movie') {
                self::assertSame(['Film'], array_column($lists, 'name'));
                self::assertSame('watching', $lists[0]['status']);
            } else {
                self::assertSame(['Rewatch', 'Erste Sichtung'], array_column($lists, 'name'));
                self::assertSame([0, 1], array_column($lists, 'watchedEpisodes'));
                self::assertSame([1, 1], array_column($lists, 'season'));
                self::assertSame(['plan to watch', 'completed'], array_column($lists, 'status'));
            }
        }
    }

    public function testPrivateTracklistSeasonAndSightingOnlyAcceptTheirOwner(): void
    {
        $this->refreshSeries($this->mockTmdb(), [['id' => 42, 'season_number' => 1]], [
            'id' => 42, 'season_number' => 1, 'episodes' => [['id' => 81, 'episode_number' => 1, 'name' => 'Pilot']],
        ]);
        $season = $this->series->getSeasons()->first();
        $owner = $this->user;
        $other = (new User())->setUsername(uniqid('other-'))
            ->setTermsAccepted(true)->setTermsAcceptedAt(new DateTimeImmutable());
        $hasher = self::getContainer()->get(UserPasswordHasherInterface::class);
        foreach ([$owner, $other] as $user) {
            $user->setPassword($hasher->hashPassword($user, 'test-password'));
            $this->entityManager->persist($user);
        }
        $list = $this->plannedTracklist($season);
        $sighting = (new TracklistEpisode())->setEpisode($season->getEpisodes()->first());
        $list->getTracklistSeason()->addTracklistEpisode($sighting);
        $this->plannedTracklist($season)->setUser($other);
        $this->entityManager->flush();

        $kernel = self::getContainer()->get('http_kernel');
        $ownerCookies = $this->loginForUser($owner);
        $otherCookies = $this->loginForUser($other);
        $listUrl = '/api/tracklists/'.$list->getId();
        $seasonUrl = '/api/tracklist-seasons/'.$list->getTracklistSeason()->getId();
        $episodeUrl = '/api/tracklist-episodes/'.$sighting->getId();
        foreach ([['GET', $listUrl], ['GET', $seasonUrl], ['DELETE', $episodeUrl], ['DELETE', $listUrl]] as [$method, $url]) {
            $response = $kernel->handle(BrowserSessionFixture::request($otherCookies, $url, $method));
            self::assertSame(404, $response->getStatusCode(), $method.' '.$url);
        }

        self::assertSame(200, $kernel->handle(BrowserSessionFixture::request($ownerCookies, $listUrl))->getStatusCode());
        self::assertSame(200, $kernel->handle(BrowserSessionFixture::request($ownerCookies, $seasonUrl))->getStatusCode());
        self::assertSame(204, $kernel->handle(BrowserSessionFixture::request($ownerCookies, $episodeUrl, 'DELETE'))->getStatusCode());
    }

    public function testTmdbIdSharedByMovieAndSeriesResolvesByType(): void
    {
        $movie = MediaDetailLookupTest::getContainer()->get(MovieDetailService::class)
            ->getMovieDetails(new MovieDetailDto(tmdbId: $this->tmdbId), $this->user);
        $series = MediaDetailLookupTest::getContainer()->get(TVSeriesDetailService::class)
            ->getTVSeriesDetails(new TVSeriesDetailDto(tmdbId: $this->tmdbId), $this->user);

        self::assertSame($this->movie->getId(), $movie->media->id);
        self::assertSame($this->series->getId(), $series->media->id);
    }

    public function testMovieEndpointRejectsLocalSeriesIdEvenWithMatchingTmdbId(): void
    {
        $this->expectException(NotFoundHttpException::class);
        MediaDetailLookupTest::getContainer()->get(MovieDetailService::class)->getMovieDetails(
            new MovieDetailDto(mediaId: $this->series->getId(), tmdbId: $this->tmdbId),
            $this->user
        );
    }

    public function testSeriesEndpointRejectsLocalMovieId(): void
    {
        $this->expectException(NotFoundHttpException::class);
        MediaDetailLookupTest::getContainer()->get(TVSeriesDetailService::class)->getTVSeriesDetails(
            new TVSeriesDetailDto(mediaId: $this->movie->getId()),
            $this->user
        );
    }

    public function testConflictingLocalAndTmdbIdsAreRejected(): void
    {
        $this->expectException(NotFoundHttpException::class);
        MediaDetailLookupTest::getContainer()->get(MovieDetailService::class)->getMovieDetails(
            new MovieDetailDto(mediaId: $this->movie->getId(), tmdbId: $this->tmdbId + 1),
            $this->user
        );
    }

    public function testRefreshIncludesNewSeasonAndEpisodesInSameDetailResponse(): void
    {
        $this->entityManager->getConnection()->executeStatement(
            'UPDATE media SET updated_at = DATE_SUB(NOW(), INTERVAL 1 DAY) WHERE id = ?',
            [$this->series->getId()]
        );
        $this->entityManager->refresh($this->series);
        $tvApi = $this->createMock(TVApi::class);
        $tvApi->expects(self::once())->method('tvSeriesDetails')
            ->willReturn(new TvSeriesDetails200Response([
                'id' => $this->tmdbId,
                'name' => 'Serie',
                'original_name' => 'Serie',
                'original_language' => 'de',
                'external_ids' => new ExternalIdsModel(),
                'number_of_seasons' => 1,
                'number_of_episodes' => 2,
                'seasons' => [new TvSeriesDetails200ResponseSeasonsInner(['id' => 42, 'season_number' => 1])],
            ]));
        $tvApi->expects(self::once())->method('tvSeasonDetails')
            ->willReturn(new TvSeasonDetails200Response([
                'id' => 42,
                'season_number' => 1,
                'name' => 'Staffel 1',
                'episodes' => [
                    new TvSeasonDetails200ResponseEpisodesInner(['id' => 81, 'episode_number' => 1, 'name' => 'Pilot']),
                    new TvSeasonDetails200ResponseEpisodesInner(['id' => 82, 'episode_number' => 2, 'name' => 'Wiedersehen']),
                ],
            ]));
        $container = self::getContainer();
        $container->set(TVApi::class, $tvApi);

        $response = $container->get(TVSeriesDetailService::class)->getTVSeriesDetails(
            new TVSeriesDetailDto(mediaId: $this->series->getId()),
            $this->user
        );

        self::assertCount(1, $response->media->seasons);
        $season = $response->media->seasons[0];
        self::assertSame(42, $season->tmdbSeasonId);
        self::assertSame([81, 82], array_column($season->episodes, 'tmdbEpisodeId'));
    }

    public function testWaitingRefreshReturnsTheSeriesAlreadyUpdatedByAnotherRequest(): void
    {
        // This request still holds an expired entity when it reaches the synchronization lock.
        $this->series->setUpdatedAt(new DateTimeImmutable('-10 minutes'));
        $this->entityManager->getConnection()->executeStatement(
            'UPDATE media SET name = ?, updated_at = ? WHERE id = ?',
            ['Already synchronized', (new DateTimeImmutable())->format('Y-m-d H:i:s'), $this->series->getId()]
        );
        $tvApi = $this->createMock(TVApi::class);
        $tvApi->expects(self::never())->method('tvSeriesDetails');
        self::getContainer()->set(TVApi::class, $tvApi);

        $response = self::getContainer()->get(TVSeriesDetailService::class)->getTVSeriesDetails(
            new TVSeriesDetailDto(mediaId: $this->series->getId()),
            $this->user
        );

        self::assertSame('Already synchronized', $response->media->name);
    }

    public function testDuplicateEpisodeIdKeepsItsFirstSeason(): void
    {
        $episode = new TvSeasonDetails200ResponseEpisodesInner(['id' => $this->tmdbId, 'episode_number' => 1]);
        $tvApi = $this->createMock(TVApi::class);
        $tvApi->expects(self::exactly(2))->method('tvSeasonDetails')->willReturnOnConsecutiveCalls(
            new TvSeasonDetails200Response(['id' => 51, 'season_number' => 1, 'episodes' => [$episode, $episode]]),
            new TvSeasonDetails200Response(['id' => 52, 'season_number' => 2, 'episodes' => [$episode]])
        );
        self::getContainer()->set(TVApi::class, $tvApi);
        self::getContainer()->get(TVSeriesSeasonService::class)->syncSeasons($this->series, [
            new TvSeriesDetails200ResponseSeasonsInner(['id' => 51, 'season_number' => 1]),
            new TvSeriesDetails200ResponseSeasonsInner(['id' => 52, 'season_number' => 2]),
        ], 'de-DE');
        $this->entityManager->flush();

        $seasons = $this->series->getSeasons()->getValues();
        self::assertCount(1, $seasons[0]->getEpisodes());
        self::assertSame(1, $seasons[0]->getEpisodeCount());
        self::assertSame($this->tmdbId, $seasons[0]->getEpisodes()->first()->getTmdbEpisodeID());
        self::assertCount(0, $seasons[1]->getEpisodes());
        self::assertSame(0, $seasons[1]->getEpisodeCount());
    }

    public function testMissingEpisodeIsHiddenButItsSightingSurvivesUntilItReturns(): void
    {
        $tmdb = $this->mockTmdb();
        $summary = [['id' => 42, 'season_number' => 1]];
        $episode = ['id' => $this->tmdbId, 'episode_number' => 1, 'name' => 'Pilot'];
        $other = ['id' => $this->tmdbId + 1, 'episode_number' => 2];
        $details = ['id' => 42, 'season_number' => 1, 'episodes' => [$episode, $other]];
        $this->refreshSeries($tmdb, $summary, $details);
        $season = $this->series->getSeasons()->first();
        $source = $season->getEpisodes()->first();
        $tracklist = $this->plannedTracklist($season);
        $sighting = (new TracklistEpisode())->setEpisode($source);
        $tracklist->getTracklistSeason()->addTracklistEpisode($sighting);
        $this->entityManager->persist($sighting);
        self::getContainer()->get(WatchActivitySynchronizer::class)->flush(episodes: [$sighting]);

        $remaining = array_replace($details, ['episodes' => [$other]]);
        $response = $this->refreshSeries($tmdb, $summary, $remaining);
        self::assertSame([$other['id']], array_column($response->media->seasons[0]->episodes, 'tmdbEpisodeId'));
        self::assertSame(1, $response->media->seasons[0]->episodeCount);
        self::assertSame($sighting->getId(), $response->tracklists[0]->tracklistSeason->tracklistEpisodes[0]->id);
        $this->entityManager->refresh($source);
        $since = $source->getTmdbMissingSince();
        self::assertNotNull($since);
        $this->refreshSeries($tmdb, $summary, $remaining);
        self::assertEquals($since, $source->getTmdbMissingSince());

        $restored = $this->refreshSeries($tmdb, $summary, $details);
        self::assertNull($source->getTmdbMissingSince());
        self::assertContains($source->getId(), array_column($restored->media->seasons[0]->episodes, 'id'));
        self::assertSame(1, (int) $this->entityManager->getConnection()->fetchOne(
            'SELECT COUNT(*) FROM watch_activity WHERE tracklist_episode_id = ?', [$sighting->getId()]
        ));
    }

    public function testMissingSeasonPreservesPlannedTracklistAndTags(): void
    {
        $tmdb = $this->mockTmdb();
        $summary = [['id' => 42, 'season_number' => 1]];
        $details = ['id' => 42, 'season_number' => 1, 'episodes' => []];
        $this->refreshSeries($tmdb, $summary, $details);
        $season = $this->series->getSeasons()->first();
        $tracklist = $this->plannedTracklist($season);
        $tag = (new TracklistTag())->setUser($this->user)->setTracklistTagType(TracklistTagType::OTHER)
            ->setTagName('Mit Freunden')->setSlug('mit-freunden')->setIsSpoiler(false)->setIsAdult(false);
        $this->entityManager->persist($tag);
        $tracklist->addTracklistTag($tag);
        $this->entityManager->flush();

        $response = $this->refreshSeries($tmdb, []);
        self::assertSame([], $response->media->seasons);
        $this->entityManager->refresh($season);
        self::assertNotNull($season->getTmdbMissingSince());
        self::assertSame($tracklist->getId(), $response->tracklists[0]->id);
        self::assertSame(TracklistStatus::PLAN_TO_WATCH, $response->tracklists[0]->status);
        self::assertSame('Mit Freunden', $response->tracklists[0]->tags[0]->tagName);

        $db = $this->entityManager->getConnection();
        $db->update('feature_rule', ['settings' => '{"state":"disabled"}'], ['feature_key' => 'tags.read']);
        self::assertSame([], $this->refreshSeries($tmdb, [])->tracklists[0]->tags);
        $db->update('feature_rule', ['settings' => '{"state":"disabled"}'], ['feature_key' => 'tracklists.read']);
        self::assertSame([], $this->refreshSeries($tmdb, [])->tracklists);
        foreach (['tags.read', 'tracklists.read'] as $key) {
            $db->update('feature_rule', ['settings' => '{"state":"released"}'], ['feature_key' => $key]);
        }

        $restored = $this->refreshSeries($tmdb, $summary, $details);
        self::assertSame($season->getId(), $restored->media->seasons[0]->id);
        self::assertNull($season->getTmdbMissingSince());
    }

    public function testFailedOrIncompleteListsKeepTheLocalCatalog(): void
    {
        $tmdb = $this->mockTmdb();
        $summary = [['id' => 42, 'season_number' => 1, 'episode_count' => 1]];
        $details = ['id' => 42, 'season_number' => 1, 'episodes' => [['id' => $this->tmdbId, 'episode_number' => 1]]];
        $initial = $this->refreshSeries($tmdb, $summary, $details)->media->seasons[0];
        $responses = [
            $this->refreshSeries($tmdb, $summary, new Response(503)),
            $this->refreshSeries($tmdb, $summary, ['id' => 42, 'season_number' => 1]),
            $this->refreshSeries($tmdb, $summary, ['id' => 42, 'episodes' => []]),
            $this->refreshSeries($tmdb, null),
        ];
        foreach ($responses as $response) {
            self::assertSame($initial->id, $response->media->seasons[0]->id);
            self::assertSame($initial->episodes[0]->id, $response->media->seasons[0]->episodes[0]->id);
            self::assertSame(1, $response->media->seasons[0]->episodeCount);
        }
    }

    /** @dataProvider missingItems */
    public function testWorkerConfirmsAbsenceOnlyOnceAndSyncCanRestoreIt(bool $isEpisode): void
    {
        $tmdb = $this->mockTmdb();
        [$item, $message] = $this->queueMissingItem($tmdb, $isEpisode);
        $tmdb->append(new Response(404), $this->tmdbJson([
            'id' => $this->tmdbId, 'number_of_seasons' => 1,
            'seasons' => [['id' => 43, 'season_number' => 1, 'episode_count' => 1]],
        ]));
        if ($isEpisode) {
            $tmdb->append($this->tmdbJson(['id' => 43, 'episodes' => [['id' => 82, 'episode_number' => 1]]]));
        }
        $this->deliver($message);
        $this->entityManager->refresh($item);
        self::assertNotNull($item->getTmdbMissingSince());
        self::assertNotNull($item->getTmdbMissingConfirmedAt());
        $this->deliver($message); // Redelivery must work with no more HTTP responses available.

        $this->refreshSeries($tmdb, [['id' => 42, 'season_number' => 1]], [
            'id' => 42, 'season_number' => 1, 'episodes' => [['id' => 81, 'episode_number' => 1]],
        ]);
        $this->entityManager->refresh($item);
        self::assertNull($item->getTmdbMissingConfirmedAt());
        self::assertNull($item->getTmdbMissingSince());
    }

    /** @dataProvider missingItems */
    public function testWorkerRestoresItemFoundByTheDetailRequest(bool $isEpisode): void
    {
        $tmdb = $this->mockTmdb();
        [$item, $message] = $this->queueMissingItem($tmdb, $isEpisode);
        $tmdb->append($this->tmdbJson(['id' => $isEpisode ? 81 : 42]));
        $this->deliver($message);
        $this->entityManager->refresh($item);
        self::assertNull($item->getTmdbMissingSince());
        self::assertNull($item->getTmdbMissingConfirmedAt());
        if ($item instanceof Episode) {
            self::assertSame(1, $item->getSeason()->getEpisodeCount());
        }
    }

    /**
     * @return iterable<string, array{bool}>
     */
    public static function missingItems(): iterable
    {
        yield 'episode' => [true];
        yield 'season' => [false];
    }

    public function testReusedEpisodeNumberDoesNotConfirmAbsenceOfAMovedEpisode(): void
    {
        $tmdb = $this->mockTmdb();
        [$episode, $message] = $this->queueMissingItem($tmdb, true);
        $originalSeason = $episode->getSeason();
        $tmdb->append(
            $this->tmdbJson(['id' => 82]),
            $this->tmdbJson(['id' => $this->tmdbId, 'number_of_seasons' => 1, 'seasons' => [
                ['id' => 43, 'season_number' => 1, 'episode_count' => 1],
            ]]),
            $this->tmdbJson(['id' => 43, 'episodes' => [['id' => 81, 'episode_number' => 13]]]),
        );
        $this->deliver($message);
        $this->entityManager->refresh($episode);
        self::assertNull($episode->getTmdbMissingSince());
        self::assertSame($originalSeason, $episode->getSeason());
    }

    public function testWorkerRecognizesARenumberedSeasonById(): void
    {
        $tmdb = $this->mockTmdb();
        [$season, $message] = $this->queueMissingItem($tmdb, false);
        $tmdb->append(new Response(404), $this->tmdbJson([
            'id' => $this->tmdbId, 'number_of_seasons' => 1,
            'seasons' => [['id' => 42, 'season_number' => 2]],
        ]));
        $this->deliver($message);
        $this->entityManager->refresh($season);
        self::assertNull($season->getTmdbMissingSince());
        self::assertNull($season->getTmdbMissingConfirmedAt());
    }

    public function testOldMessageCannotConfirmANewMarkOrOverwriteAConcurrentReturn(): void
    {
        $tmdb = $this->mockTmdb();
        [$season, $old] = $this->queueMissingItem($tmdb, false);
        $this->refreshSeries($tmdb, [['id' => 42, 'season_number' => 1]], ['id' => 42, 'season_number' => 1, 'episodes' => []]);
        $this->deliver($old); // Foreground sync already cleared the mark. No HTTP call.
        $this->refreshSeries($tmdb, []);
        $messages = $this->queuedChecks($season);
        self::assertCount(2, $messages);
        $new = $messages[0]->token === $old->token ? $messages[1] : $messages[0];
        $this->deliver($old);
        $tmdb->append(new Response(404), function () use ($season): Response {
            $season->recordTmdbPresence(true);
            $this->entityManager->flush();
            return $this->tmdbJson(['id' => $this->tmdbId, 'number_of_seasons' => 0, 'seasons' => []]);
        });
        $this->deliver($new);
        $this->entityManager->refresh($season);
        self::assertNull($season->getTmdbMissingSince());
        self::assertNull($season->getTmdbMissingConfirmedAt());
    }

    public function testInconclusiveResponsesLeaveTheMessageRetryable(): void
    {
        $tmdb = $this->mockTmdb();
        [$episode, $message] = $this->queueMissingItem($tmdb, true);
        $tmdb->append(new Response(503), new Response(404), $this->tmdbJson([
            'id' => $this->tmdbId, 'number_of_seasons' => 1, 'seasons' => [['id' => 42, 'season_number' => 1, 'episode_count' => 1]],
        ]), $this->tmdbJson(['id' => 42, 'episodes' => []]));
        foreach ([503, 0] as $expectedCode) {
            try {
                $this->deliver($message);
                self::fail('An inconclusive response must be retried by Messenger.');
            } catch (HandlerFailedException $exception) {
                self::assertSame($expectedCode, $exception->getPrevious()->getCode());
            }
            $this->entityManager->refresh($episode);
            self::assertNotNull($episode->getTmdbMissingSince());
            self::assertNull($episode->getTmdbMissingConfirmedAt());
        }
        $tmdb->append($this->tmdbJson(['id' => 81]));
        $this->deliver($message);
        self::assertNull($episode->getTmdbMissingSince());
    }

    public function testArchiveKeepsEachUsersSightingsAndRollsBackOnFailure(): void
    {
        $tmdb = $this->mockTmdb();
        $summary = [['id' => 42, 'season_number' => 1]];
        $this->refreshSeries($tmdb, $summary, ['id' => 42, 'season_number' => 1, 'episodes' => [
            ['id' => 81, 'episode_number' => 1, 'name' => 'Der Anfang', 'runtime' => 24],
        ]]);
        $season = $this->series->getSeasons()->first();
        $episode = $season->getEpisodes()->first();
        $secondUser = (new User())->setUsername(uniqid('archive-'))
            ->setTermsAccepted(true)->setTermsAcceptedAt(new DateTimeImmutable());
        $hasher = self::getContainer()->get(UserPasswordHasherInterface::class);
        foreach ([$this->user, $secondUser] as $user) {
            $user->setPassword($hasher->hashPassword($user, 'test-password'));
        }
        $this->entityManager->persist($secondUser);
        $sightings = [];
        foreach ([[$this->user, 'Erste Sichtung', '2025-03-10 20:15:12'],
                  [$this->user, 'Rewatch', '2026-03-10 21:00:00'],
                  [$secondUser, 'Mit Freunden', null]] as [$owner, $name, $date]) {
            $tracklist = $this->plannedTracklist($season)->setUser($owner)->setTracklistName($name);
            $sighting = (new TracklistEpisode())->setEpisode($episode)
                ->setWatchDate($date === null ? null : new \DateTime($date))
                ->setWatchVisibilityOverride($date === null ? null : WatchActivityVisibility::PRIVATE);
            $tracklist->getTracklistSeason()->addTracklistEpisode($sighting);
            $sightings[] = $sighting;
        }
        self::getContainer()->get(WatchActivitySynchronizer::class)->flush(episodes: $sightings);
        $this->refreshSeries($tmdb, $summary, ['id' => 42, 'season_number' => 1, 'episodes' => []]);
        $db = $this->entityManager->getConnection();
        $message = $this->confirmEpisode($tmdb, $episode);
        self::assertSame(3, (int) $db->fetchOne('SELECT COUNT(*) FROM tracklist_episode WHERE episode_id = ?', [$episode->getId()]));

        // The last user's archive insert fails. Both users must keep all originals for the retry.
        $db->insert('archived_episode', ['user_id' => $secondUser->getId(), 'source_sighting_id' => $sightings[2]->getId(),
            'archived_at' => '2026-03-10 22:00:00', 'snapshot' => '{}']);
        try {
            $this->deliver($message);
            self::fail('Expected the duplicate source sighting to abort the archive.');
        } catch (HandlerFailedException $exception) {
            self::assertInstanceOf(\Doctrine\DBAL\Exception\UniqueConstraintViolationException::class, $exception->getPrevious());
        }
        self::assertSame(0, (int) $db->fetchOne('SELECT COUNT(*) FROM archived_episode WHERE user_id = ?', [$this->user->getId()]));
        self::assertSame(1, (int) $db->fetchOne('SELECT COUNT(*) FROM episode WHERE id = ?', [$episode->getId()]));
        self::assertSame(3, (int) $db->fetchOne('SELECT COUNT(*) FROM tracklist_episode WHERE episode_id = ?', [$episode->getId()]));
        self::assertSame(3, (int) $db->fetchOne('SELECT COUNT(*) FROM watch_activity WHERE episode_id = ?', [$episode->getId()]));
        $db->delete('archived_episode', ['source_sighting_id' => $sightings[2]->getId()]);
        $this->deliver($message);
        $this->deliver($message);
        foreach (['episode' => 'id', 'watch_activity' => 'episode_id', 'tracklist_episode' => 'episode_id'] as $table => $column) {
            self::assertSame(0, (int) $db->fetchOne("SELECT COUNT(*) FROM $table WHERE $column = ?", [$episode->getId()]));
        }
        self::assertSame(3, (int) $db->fetchOne('SELECT COUNT(*) FROM tracklist_season WHERE season_id = ?', [$season->getId()]));

        // A later request may import the catalog episode again, while the personal sightings stay archived.
        $this->entityManager->clear();
        $this->series = $this->entityManager->find(Media::class, $this->series->getId());
        $this->user = $this->entityManager->find(User::class, $this->user->getId());
        $secondUser = $this->entityManager->find(User::class, $secondUser->getId());
        $restored = $this->refreshSeries($tmdb, $summary, ['id' => 42, 'season_number' => 1,
            'episodes' => [['id' => 81, 'episode_number' => 2]]]);
        $newId = $restored->media->seasons[0]->episodes[0]->id;
        self::assertNotSame($episode->getId(), $newId);
        self::assertSame(0, (int) $db->fetchOne('SELECT COUNT(*) FROM tracklist_episode WHERE episode_id = ?', [$newId]));

        $firstCookies = $this->loginForUser($this->user);
        $secondCookies = $this->loginForUser($secondUser);
        $first = $this->personalArchive($firstCookies);
        $second = $this->personalArchive($secondCookies);
        self::assertCount(2, $first);
        self::assertCount(1, $second);
        $byList = array_column(array_column($first, 'snapshot'), null, 'tracklistName');
        self::assertSame('2025-03-10 20:15:12', $byList['Erste Sichtung']['watchDate']);
        self::assertSame('2026-03-10 21:00:00', $byList['Rewatch']['watchDate']);
        self::assertSame('private', $byList['Rewatch']['visibilityOverride']);
        self::assertSame('Mit Freunden', $second[0]['snapshot']['tracklistName']);
        self::assertNull($second[0]['snapshot']['watchDate']);
        self::assertSame('Der Anfang', $second[0]['snapshot']['episodeName']);
        self::assertSame(24, $second[0]['snapshot']['runtime']);
        $path = '/api/archive/episodes/' . $second[0]['id'];
        $kernel = self::getContainer()->get('http_kernel');
        self::assertSame(404, $kernel->handle(BrowserSessionFixture::request($firstCookies, $path, 'DELETE'))->getStatusCode());
        self::assertSame(204, $kernel->handle(BrowserSessionFixture::request($secondCookies, $path, 'DELETE'))->getStatusCode());
        self::assertSame([], $this->personalArchive($secondCookies));
        self::assertCount(2, $this->personalArchive($firstCookies));
    }

    public function testArchiveSkipsReturnedEpisodeAndDefersMissingSeason(): void
    {
        $tmdb = $this->mockTmdb();
        [$episode] = $this->queueMissingItem($tmdb, true);
        $message = $this->confirmEpisode($tmdb, $episode);
        $this->refreshSeries($tmdb, []);
        $this->deliver($message);
        $db = $this->entityManager->getConnection();
        self::assertSame(1, (int) $db->fetchOne('SELECT COUNT(*) FROM episode WHERE id = ?', [$episode->getId()]));
        $summary = [['id' => 42, 'season_number' => 1]];
        $this->refreshSeries($tmdb, $summary, ['id' => 42, 'season_number' => 1, 'episodes' => []]);
        $new = $this->archiveMessage($episode);
        self::assertNotSame($message->token, $new->token);
        $this->refreshSeries($tmdb, $summary, ['id' => 42, 'season_number' => 1, 'episodes' => [['id' => 81, 'episode_number' => 1]]]);
        $this->deliver($new);
        self::assertSame(1, (int) $db->fetchOne('SELECT COUNT(*) FROM episode WHERE id = ? AND tmdb_missing_since IS NULL', [$episode->getId()]));
    }

    public function testConfirmedEpisodeWithoutSightingsCanBeRemoved(): void
    {
        $tmdb = $this->mockTmdb();
        [$episode] = $this->queueMissingItem($tmdb, true);
        $this->deliver($this->confirmEpisode($tmdb, $episode));
        self::assertFalse($this->entityManager->getConnection()->fetchOne('SELECT id FROM episode WHERE id = ?', [$episode->getId()]));
    }

    public function testSeasonArchivePreservesBothOwnersListsBeforeDeletingTheSeason(): void
    {
        $tmdb = $this->mockTmdb();
        $first = ['id' => 41, 'season_number' => 1];
        $second = ['id' => 42, 'season_number' => 2];
        $firstDetails = $first + ['episodes' => []];
        $secondDetails = $second + ['name' => 'Zweite Staffel', 'episodes' => [
            ['id' => 81, 'episode_number' => 1, 'name' => 'Anfang', 'runtime' => 24],
            ['id' => 82, 'episode_number' => 2, 'name' => 'Weiter', 'runtime' => 25],
        ]];
        $this->refreshSeries($tmdb, [$first, $second], $firstDetails, $secondDetails);
        [$otherSeason, $season] = $this->series->getSeasons()->getValues();
        $watcher = (new User())->setUsername(uniqid('season-archive-'))
            ->setTermsAccepted(true)->setTermsAcceptedAt(new DateTimeImmutable());
        $hasher = self::getContainer()->get(UserPasswordHasherInterface::class);
        foreach ([$this->user, $watcher] as $user) {
            $user->setPassword($hasher->hashPassword($user, 'test-password'));
        }
        $this->entityManager->persist($watcher);
        $planned = $this->plannedTracklist($season)->setTracklistName('Für später')->setComment('Gemeinsam anfangen');
        $watching = $this->plannedTracklist($season)->setUser($watcher)->setTracklistName('Freitags')
            ->setStatus(TracklistStatus::WATCHING)->setRating(8);
        $watching->getTracklistSeason()->setCustomPartNumber(3);
        $unrelated = $this->plannedTracklist($otherSeason);
        foreach (['Anime', 'Mit Freunden'] as $name) {
            $tag = (new TracklistTag())->setUser($this->user)->setTracklistTagType(TracklistTagType::OTHER)
                ->setTagName($name)->setSlug(strtolower(str_replace(' ', '-', $name)))->setColor('#1188aa')->setIsSpoiler(false)->setIsAdult(false);
            $this->entityManager->persist($tag);
            $planned->addTracklistTag($tag);
            $unrelated->addTracklistTag($tag);
        }
        $sightings = [];
        foreach ($season->getEpisodes() as $episode) {
            $sighting = (new TracklistEpisode())->setEpisode($episode);
            if ($episode->getEpisodeNumber() === 1) {
                $sighting->setWatchDate(new \DateTime('2025-03-10 20:15:12'))->setWatchVisibilityOverride(WatchActivityVisibility::PRIVATE);
            }
            $watching->getTracklistSeason()->addTracklistEpisode($sighting);
            $sightings[] = $sighting;
        }
        self::getContainer()->get(WatchActivitySynchronizer::class)->flush(episodes: $sightings);
        $this->refreshSeries($tmdb, [$first], $firstDetails);
        $tmdb->append(new Response(404), $this->tmdbJson(['id' => $this->tmdbId, 'number_of_seasons' => 1, 'seasons' => [$first]]));
        $this->deliver($this->queuedChecks($season)[0]);
        $message = $this->seasonArchiveMessage($season);
        $db = $this->entityManager->getConnection();

        // Fail the second insert after the planned tracklist has been copied in the transaction.
        $db->insert('archived_season', ['user_id' => $watcher->getId(), 'source_tracklist_id' => $watching->getId(),
            'archived_at' => '2026-03-10 22:00:00', 'snapshot' => '{}']);
        try {
            $this->deliver($message);
            self::fail('Both source lists must survive an archive write failure.');
        } catch (HandlerFailedException $exception) {
            self::assertInstanceOf(\Doctrine\DBAL\Exception\UniqueConstraintViolationException::class, $exception->getPrevious());
        }
        self::assertSame(0, (int) $db->fetchOne('SELECT COUNT(*) FROM archived_season WHERE source_tracklist_id = ?', [$planned->getId()]));
        self::assertSame(1, (int) $db->fetchOne('SELECT COUNT(*) FROM season WHERE id = ?', [$season->getId()]));
        self::assertSame(2, (int) $db->fetchOne('SELECT COUNT(*) FROM tracklist_season WHERE season_id = ?', [$season->getId()]));
        self::assertSame(2, (int) $db->fetchOne('SELECT COUNT(*) FROM tracklist_tracklist_tag WHERE tracklist_id = ?', [$planned->getId()]));
        self::assertSame(2, (int) $db->fetchOne('SELECT COUNT(*) FROM tracklist_episode WHERE tracklist_season_id = ?', [$watching->getTracklistSeason()->getId()]));
        self::assertSame(2, (int) $db->fetchOne('SELECT COUNT(*) FROM watch_activity WHERE tracklist_id = ?', [$watching->getId()]));
        $db->delete('archived_season', ['source_tracklist_id' => $watching->getId()]);
        $this->deliver($message);
        $this->deliver($message);
        self::assertFalse($db->fetchOne('SELECT id FROM season WHERE id = ?', [$season->getId()]));
        self::assertFalse($db->fetchOne('SELECT id FROM episode WHERE season_id = ?', [$season->getId()]));
        self::assertFalse($db->fetchOne('SELECT id FROM tracklist WHERE id IN (?, ?)', [$planned->getId(), $watching->getId()]));
        self::assertFalse($db->fetchOne('SELECT id FROM watch_activity WHERE tracklist_id = ?', [$watching->getId()]));
        self::assertSame(2, (int) $db->fetchOne('SELECT COUNT(*) FROM tracklist_tracklist_tag WHERE tracklist_id = ?', [$unrelated->getId()]));

        // A later catalog import must not restore either personal list.
        $this->entityManager->clear();
        $this->series = $this->entityManager->find(Media::class, $this->series->getId());
        $this->user = $this->entityManager->find(User::class, $this->user->getId());
        $watcher = $this->entityManager->find(User::class, $watcher->getId());
        $this->refreshSeries($tmdb, [$first, $second], $firstDetails, $secondDetails);
        self::assertSame(1, (int) $db->fetchOne('SELECT COUNT(*) FROM tracklist WHERE media_id = ?', [$this->series->getId()]));
        $plannerCookies = $this->loginForUser($this->user);
        $watcherCookies = $this->loginForUser($watcher);
        $plannerArchive = $this->personalArchive($plannerCookies, 'seasons');
        $watcherArchive = $this->personalArchive($watcherCookies, 'seasons');
        self::assertCount(1, $plannerArchive);
        self::assertCount(1, $watcherArchive);
        $plan = $plannerArchive[0]['snapshot'];
        self::assertSame('Für später', $plan['tracklistName']);
        self::assertSame('plan to watch', $plan['status']);
        self::assertSame('Gemeinsam anfangen', $plan['comment']);
        self::assertSame(['Anime', 'Mit Freunden'], array_column($plan['tags'], 'name'));
        self::assertSame('#1188aa', $plan['tags'][0]['color']);
        self::assertSame([], $plan['sightings']);
        $watched = $watcherArchive[0]['snapshot'];
        self::assertSame('Freitags', $watched['tracklistName']);
        self::assertSame('watching', $watched['status']);
        self::assertSame(3, $watched['customPartNumber']);
        self::assertSame(8, $watched['rating']);
        self::assertSame([], $watched['tags']);
        self::assertSame(['Anfang', 'Weiter'], array_column($watched['sightings'], 'episodeName'));
        self::assertSame(['2025-03-10 20:15:12', null], array_column($watched['sightings'], 'watchDate'));
        self::assertSame('private', $watched['sightings'][0]['visibilityOverride']);
        $path = '/api/archive/seasons/' . $plannerArchive[0]['id'];
        $kernel = self::getContainer()->get('http_kernel');
        self::assertSame(404, $kernel->handle(BrowserSessionFixture::request($watcherCookies, $path, 'DELETE'))->getStatusCode());
        self::assertSame(204, $kernel->handle(BrowserSessionFixture::request($plannerCookies, $path, 'DELETE'))->getStatusCode());
        self::assertSame([], $this->personalArchive($plannerCookies, 'seasons'));
        self::assertCount(1, $this->personalArchive($watcherCookies, 'seasons'));
    }

    public function testExistingSeasonConfirmationIsQueuedAndReturnCancelsItsArchive(): void
    {
        $tmdb = $this->mockTmdb();
        [$season] = $this->queueMissingItem($tmdb, false);
        $season->confirmTmdbAbsence(); // Existing confirmation from before the season archive was deployed.
        $this->entityManager->flush();
        $this->refreshSeries($tmdb, []);
        $message = $this->seasonArchiveMessage($season);
        $this->refreshSeries($tmdb, [['id' => 42, 'season_number' => 1]], ['id' => 42, 'season_number' => 1, 'episodes' => []]);
        $this->deliver($message);
        self::assertSame(1, (int) $this->entityManager->getConnection()->fetchOne(
            'SELECT COUNT(*) FROM season WHERE id = ? AND tmdb_missing_since IS NULL', [$season->getId()]));
    }

    private function seasonArchiveMessage(Season $season): ArchiveConfirmedSeason
    {
        foreach (self::getContainer()->get('messenger.transport.async')->all() as $envelope) {
            $message = $envelope->getMessage();
            if ($message instanceof ArchiveConfirmedSeason && $message->seasonId === $season->getId()) {
                return $message;
            }
        }
        self::fail('Expected an archive message for the confirmed season.');
    }

    private function confirmEpisode(MockHandler $tmdb, Episode $episode): ArchiveConfirmedEpisode
    {
        $tmdb->append(new Response(404), $this->tmdbJson(['id' => $this->tmdbId, 'number_of_seasons' => 1,
            'seasons' => [['id' => 42, 'season_number' => 1, 'episode_count' => 0]]]),
            $this->tmdbJson(['id' => 42, 'episodes' => []]));
        $this->deliver($this->queuedChecks($episode)[0]);
        return $this->archiveMessage($episode);
    }

    private function archiveMessage(Episode $episode): ArchiveConfirmedEpisode
    {
        $token = $this->entityManager->getConnection()->fetchOne('SELECT tmdb_verification_token FROM episode WHERE id = ?', [$episode->getId()]);
        foreach (self::getContainer()->get('messenger.transport.async')->all() as $envelope) {
            $message = $envelope->getMessage();
            if ($message instanceof ArchiveConfirmedEpisode && $message->episodeId === $episode->getId() && $message->token === $token) {
                return $message;
            }
        }
        self::fail('The confirmed episode must have a queued archive message.');
    }

    /** @return array<string, string> */
    private function loginForUser(User $user): array
    {
        return BrowserSessionFixture::login(self::getContainer()->get('http_kernel'), $user->getUsername());
    }

    /**
     * @param array<string, string> $cookies
     * @return array<mixed>
     */
    private function personalArchive(array $cookies, string $resource = 'episodes'): array
    {
        $response = self::getContainer()->get('http_kernel')->handle(BrowserSessionFixture::request($cookies, '/api/archive/' . $resource));
        self::assertSame(200, $response->getStatusCode());
        return json_decode($response->getContent(), true, flags: JSON_THROW_ON_ERROR);
    }

    /** @return array{Episode|Season, VerifyMissingTmdbItem} */
    private function queueMissingItem(MockHandler $tmdb, bool $isEpisode): array
    {
        $summary = [['id' => 42, 'season_number' => 1]];
        $this->refreshSeries($tmdb, $summary, ['id' => 42, 'season_number' => 1, 'episodes' => [['id' => 81, 'episode_number' => 1]]]);
        $season = $this->series->getSeasons()->first();
        $item = $isEpisode ? $season->getEpisodes()->first() : $season;
        if ($isEpisode) {
            $this->refreshSeries($tmdb, $summary, ['id' => 42, 'season_number' => 1, 'episodes' => []]);
            $this->refreshSeries($tmdb, $summary, ['id' => 42, 'season_number' => 1, 'episodes' => []]);
        } else {
            $this->refreshSeries($tmdb, []);
            $this->refreshSeries($tmdb, []);
        }
        $messages = $this->queuedChecks($item);
        self::assertCount(1, $messages);
        return [$item, $messages[0]];
    }

    /** @return VerifyMissingTmdbItem[] */
    private function queuedChecks(Episode|Season $item): array
    {
        $messages = [];
        foreach (self::getContainer()->get('messenger.transport.async')->all() as $envelope) {
            $message = $envelope->getMessage();
            if ($message instanceof VerifyMissingTmdbItem && $message->localId === $item->getId()
                && $message->isEpisode === ($item instanceof Episode)) {
                $messages[] = $message;
            }
        }
        return $messages;
    }

    private function deliver(VerifyMissingTmdbItem|ArchiveConfirmedEpisode|ArchiveConfirmedSeason $message): void
    {
        self::getContainer()->get(MessageBusInterface::class)->dispatch($message, [new ReceivedStamp('async')]);
    }

    /**
     * @param array<mixed> $data
     */
    private function tmdbJson(array $data): Response
    {
        return new Response(200, [], json_encode($data, JSON_THROW_ON_ERROR));
    }

    private function mockTmdb(): MockHandler
    {
        $handler = new MockHandler();
        self::getContainer()->set(TVApi::class, new TVApi(new Client(['handler' => HandlerStack::create($handler)])));
        return $handler;
    }

    /**
     * @param array<mixed>|null $seasons
     * @param array<mixed>|Response ...$details
     */
    private function refreshSeries(MockHandler $handler, ?array $seasons, array|Response ...$details): MediaResponseDto
    {
        $this->entityManager->getConnection()->executeStatement(
            'UPDATE media SET updated_at = DATE_SUB(NOW(), INTERVAL 1 DAY) WHERE id = ?', [$this->series->getId()]
        );
        $this->entityManager->refresh($this->series);
        $series = ['id' => $this->tmdbId, 'name' => 'Serie', 'original_name' => 'Serie', 'original_language' => 'de',
            'external_ids' => (object) [], 'number_of_seasons' => count($seasons ?? [])];
        if ($seasons !== null) {
            $series['seasons'] = $seasons;
        }
        $handler->append(new Response(200, [], json_encode($series, JSON_THROW_ON_ERROR)));
        foreach ($details as $detail) {
            $handler->append($detail instanceof Response ? $detail : new Response(200, [], json_encode($detail, JSON_THROW_ON_ERROR)));
        }

        return self::getContainer()->get(TVSeriesDetailService::class)->getTVSeriesDetails(
            new TVSeriesDetailDto(mediaId: $this->series->getId()), $this->user
        );
    }

    private function plannedTracklist(Season $season): Tracklist
    {
        $tracklist = (new Tracklist())->setMedia($this->series)->setUser($this->user)
            ->setTracklistName('Geplant')->setStatus(TracklistStatus::PLAN_TO_WATCH)->setIsRewatching(false)
            ->setTracklistSeason((new TracklistSeason())->setSeason($season));
        $this->entityManager->persist($tracklist);
        return $tracklist;
    }

    private function createMedia(MediaType $type): Media
    {
        $media = (new Media())
            ->setType($type)
            ->setTmdbID($this->tmdbId)
            ->setName($type->value)
            ->setOriginalName($type->value)
            ->setDescription('');
        $this->entityManager->persist($media);

        return $media;
    }
}
