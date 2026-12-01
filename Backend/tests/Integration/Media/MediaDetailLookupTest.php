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
