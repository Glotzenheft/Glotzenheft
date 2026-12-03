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

use App\Entity\Media;
use App\Entity\User;
use App\Enum\MediaType;
use App\Enum\SecurityQuestions;
use App\Model\Request\Movie\MovieDetailDto;
use App\Model\Request\TV\TVSeriesDetailDto;
use App\Service\TMDB\Movies\MovieDetailService;
use App\Service\TMDB\TVSeries\TVSeriesDetailService;
use App\Service\TMDB\TVSeries\TVSeriesSeasonService;
use App\TmdbApi\Api\TVApi;
use App\TmdbApi\Model\ExternalIdsModel;
use App\TmdbApi\Model\TvSeasonDetails200Response;
use App\TmdbApi\Model\TvSeasonDetails200ResponseEpisodesInner;
use App\TmdbApi\Model\TvSeriesDetails200Response;
use App\TmdbApi\Model\TvSeriesDetails200ResponseSeasonsInner;
use DateTimeImmutable;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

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
            ->setSecurityQuestion(SecurityQuestions::PET_COLOR)
            ->setSecurityAnswer('unused')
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
            new TvSeriesDetails200ResponseSeasonsInner(['season_number' => 1]),
            new TvSeriesDetails200ResponseSeasonsInner(['season_number' => 2]),
        ], 'de-DE');
        $this->entityManager->flush();

        $seasons = $this->series->getSeasons()->getValues();
        self::assertCount(1, $seasons[0]->getEpisodes());
        self::assertSame(1, $seasons[0]->getEpisodeCount());
        self::assertSame($this->tmdbId, $seasons[0]->getEpisodes()->first()->getTmdbEpisodeID());
        self::assertCount(0, $seasons[1]->getEpisodes());
        self::assertSame(0, $seasons[1]->getEpisodeCount());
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
