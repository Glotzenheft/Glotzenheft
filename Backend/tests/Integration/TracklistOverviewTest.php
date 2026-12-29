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

use App\Entity\Episode;
use App\Entity\Media;
use App\Entity\Season;
use App\Entity\TracklistEpisode;
use App\Entity\TracklistSeason;
use App\Entity\Tracklist;
use App\Entity\TracklistTag;
use App\Entity\User;
use App\Enum\MediaType;
use App\Enum\TracklistStatus;
use App\Enum\TracklistTagType;
use App\Model\Request\Tracklist\TracklistOverviewRequestDto;
use App\Service\Tracklist\TracklistService;
use App\Service\TracklistTag\TracklistTagService;
use DateTimeImmutable;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

final class TracklistOverviewTest extends KernelTestCase
{
    public function testPaginationFiltersAndCompleteTags(): void
    {
        $em = self::getContainer()->get(EntityManagerInterface::class);
        $service = self::getContainer()->get(TracklistService::class);
        $em->beginTransaction();
        try {
            $user = $this->newUser();
            $user->setPassword(self::getContainer()->get(UserPasswordHasherInterface::class)
                ->hashPassword($user, 'test-password'));
            $other = $this->newUser();
            $media = (new Media())->setType(MediaType::Movie)->setTmdbID(random_int(1000000000, 2000000000))
                ->setName('Test')->setOriginalName('100% Film')->setDescription('');
            $adult = (new Media())->setType(MediaType::Movie)->setTmdbID($media->getTmdbID() + 1)
                ->setName('Adult')->setOriginalName('100% Film')->setDescription('')->setAdult(true);
            $em->persist($adult);
            $em->persist($user);
            $em->persist($other);
            $em->persist($media);
            for ($i = 0; $i < 26; ++$i) {
                $row = (new Tracklist())->setUser($i === 0 ? $other : $user)->setMedia($media)
                    ->setTracklistName('Same')->setStatus(TracklistStatus::PLAN_TO_WATCH)->setIsRewatching(false);
                if ($i === 1) {
                    $row->setMedia($adult)->setRating(9)->setLanguage('de')->setSubtitle('en')->setIsRewatching(true)
                        ->setComment('Test')->setCustomPosterPath('/test.jpg')->setCustomAirDate(new DateTimeImmutable('2020-02-01'))
                        ->setStartDate(new DateTimeImmutable('2020-02-02'))->setFinishDate(new DateTimeImmutable('2020-02-03'));
                    foreach (['one', 'two'] as $name) {
                        $tag = (new TracklistTag())->setUser($user)->setTracklistTagType(TracklistTagType::OTHER)
                            ->setTagName($name)->setSlug($name)->setIsSpoiler(false)->setIsAdult(false);
                        $em->persist($tag);
                        $row->addTracklistTag($tag);
                    }
                }
                $em->persist($row);
            }
            $em->flush();
            $em->clear();
            $first = $service->getOverview($user, new TracklistOverviewRequestDto());
            $last = $service->getOverview($user, new TracklistOverviewRequestDto(page: 2));
            self::assertSame(25, $first['total']);
            self::assertCount(24, $first['items']);
            self::assertCount(2, $first['items'][0]->tags);
            self::assertCount(1, $last['items']);
            self::assertNotContains($last['items'][0]->id, array_column($first['items'], 'id'));

            $em->clear();
            $tag = self::getContainer()->get(TracklistTagService::class)
                ->getTracklistTagWithTracklists($user, $first['items'][0]->tags[0]->id);
            self::assertCount(2, $tag->tracklists[0]->tags);

            $db = $em->getConnection();
            $db->update('feature_rule', ['settings' => '{"state":"disabled"}'], ['feature_key' => 'tags.read']);
            self::assertSame([], $service->getOverview($user, new TracklistOverviewRequestDto())['items'][0]->tags);
            self::assertSame([], $service->getTracklist($first['items'][0]->id, $user)->tags);
            $db->update('feature_rule', ['settings' => '{"state":"released"}'], ['feature_key' => 'tags.read']);
            $db->update('feature_rule', ['settings' => '{"state":"disabled"}'], ['feature_key' => 'tracklists.read']);
            $tags = self::getContainer()->get(TracklistTagService::class);
            $restricted = $tags->getTracklistTagWithTracklists($user, $tag->id);
            self::assertSame([], $restricted->tracklists);
            self::assertNull($restricted->statistics);
            foreach ($tags->getAllTracklistTagsWithTracklists($user) as $item) {
                self::assertSame([], $item->tracklists);
            }
            $db->update('feature_rule', ['settings' => '{"state":"released"}'], ['feature_key' => 'tracklists.read']);

            $match = $service->getOverview($user, new TracklistOverviewRequestDto(
                search: '% film', status: ['plan to watch'], mediaType: ['movie'], rating: ['9', '8']
            ));
            self::assertSame(1, $match['filtered']);
            self::assertSame(25, $match['total']);
            foreach (['episodeCount', 'releaseDate', 'tracklistRating', 'tracklistStartDateTime', 'tracklistFinishDateTime'] as $sort) {
                $page = $service->getOverview($user, new TracklistOverviewRequestDto(
                    rating: ['9', 'unrated'], sortBy: $sort
                ));
                self::assertSame(9, $page['items'][0]->tracklistRating);
            }
            $adultPage = $service->getOverview($user, new TracklistOverviewRequestDto(features: ['adult']));
            self::assertSame(1, $adultPage['filtered']);
            self::assertTrue($adultPage['items'][0]->mediaAdult);
            $regular = $service->getOverview($user, new TracklistOverviewRequestDto(exclude: ['adult']));
            self::assertSame(24, $regular['filtered']);
            self::assertFalse($regular['items'][0]->mediaAdult);
            $present = ['adult', 'language', 'subtitle', 'rewatching', 'tags', 'multipleTags', 'comment', 'customPoster',
                'customAirDate', 'startDate', 'finishDate', 'poster', 'releaseDate'];
            $absent = array_values(array_diff(TracklistOverviewRequestDto::FEATURES, $present));
            $withDetails = $service->getOverview($user, new TracklistOverviewRequestDto(
                features: $present, exclude: [...$absent, 'unrated', 'watching', 'tv']
            ));
            self::assertSame(1, $withDetails['filtered']);
            self::assertTrue($withDetails['items'][0]->hasComment);
            self::assertSame(24, $service->getOverview($user, new TracklistOverviewRequestDto(
                exclude: [...$present, '9']
            ))['filtered']);
            self::assertSame(24, $service->getOverview($user, new TracklistOverviewRequestDto(exclude: ['9']))['filtered']);
            self::assertSame(0, $service->getOverview($user, new TracklistOverviewRequestDto(exclude: ['movie']))['filtered']);
            self::assertSame(0, $service->getOverview($user, new TracklistOverviewRequestDto(exclude: ['plan to watch']))['filtered']);
            foreach (['tagCount', 'watchedEpisodes', 'mediaName', 'mediaOriginalName', 'createdAt', 'updatedAt', 'mediaRunTime'] as $sort) {
                $sorted = $service->getOverview($user, new TracklistOverviewRequestDto(sortBy: $sort, sortOrder: 'desc'));
                self::assertCount(24, $sorted['items']);
                if ($sort === 'tagCount') {
                    self::assertCount(2, $sorted['items'][0]->tags);
                }
            }

            $kernel = self::getContainer()->get('http_kernel');
            $cookies = BrowserSessionFixture::login($kernel, $user->getUsername());
            $get = static fn(string $query) => $kernel->handle(BrowserSessionFixture::request(
                $cookies, '/api/tracklists/overview?'.$query
            ));
            $response = $get('page=1&search=&status[]=plan%20to%20watch&mediaType[]=movie&rating[]=8&rating[]=9&sortOrder=desc');
            self::assertSame(200, $response->getStatusCode());
            $body = json_decode($response->getContent(), true, flags: JSON_THROW_ON_ERROR);
            self::assertSame(1, $body['filtered']);
            self::assertCount(2, $body['items'][0]['tags']);
            $response = $get('features[]=language&features[]=subtitle&exclude[]=watching&exclude[]=unrated&sortBy=tagCount');
            self::assertSame(200, $response->getStatusCode());
            self::assertSame(1, json_decode($response->getContent(), true, flags: JSON_THROW_ON_ERROR)['filtered']);
            self::assertSame(422, $get('exclude[]=unknown')->getStatusCode());
            self::assertSame(422, $get('page=0&sortBy=unknown')->getStatusCode());
        } finally {
            $em->rollback();
        }
    }

    public function testSeasonProgressAndPartLengthBelongToEachTracklist(): void
    {
        $em = self::getContainer()->get(EntityManagerInterface::class);
        $em->beginTransaction();
        try {
            $user = $this->newUser();
            $id = random_int(1000000000, 2000000000);
            $series = (new Media())->setType(MediaType::TV)->setTmdbID($id)
                ->setName('Serie')->setOriginalName('Series')->setDescription('');
            $season = (new Season())->setMedia($series)->setTmdbSeasonID($id)
                ->setName('Staffel')->setOverview('')->setSeasonNumber(1)->setEpisodeCount(12);
            $episode = (new Episode())->setSeason($season)->setTmdbEpisodeID($id)
                ->setName('Pilot')->setOverview('')->setEpisodeNumber(1)->setRuntime(30);
            foreach ([$user, $series, $season, $episode] as $entity) {
                $em->persist($entity);
            }
            foreach (['Full', 'Part'] as $name) {
                $progress = (new TracklistSeason())->setSeason($season);
                if ($name === 'Part') {
                    $progress->setStartEpisodeNumber(1)->setEndEpisodeNumber(4)
                        ->addTracklistEpisode((new TracklistEpisode())->setEpisode($episode));
                }
                $em->persist((new Tracklist())->setUser($user)->setMedia($series)->setTracklistName($name)
                    ->setTracklistSeason($progress)->setStatus(TracklistStatus::WATCHING)->setIsRewatching(false));
            }
            $em->flush();
            $em->clear();
            $page = self::getContainer()->get(TracklistService::class)->getOverview(
                $user, new TracklistOverviewRequestDto(sortBy: 'episodeCount')
            );
            self::assertSame(['Part', 'Full'], array_column($page['items'], 'tracklistName'));
            self::assertSame([1, 0], array_column($page['items'], 'watchedEpisodes'));
            $service = self::getContainer()->get(TracklistService::class);
            $byProgress = $service->getOverview($user, new TracklistOverviewRequestDto(sortBy: 'watchedEpisodes', sortOrder: 'desc'));
            self::assertSame(['Part', 'Full'], array_column($byProgress['items'], 'tracklistName'));
            $unseen = $service->getOverview($user, new TracklistOverviewRequestDto(exclude: ['watched', 'episodeRange']));
            self::assertSame(['Full'], array_column($unseen['items'], 'tracklistName'));
        } finally {
            $em->rollback();
        }
    }

    private function newUser(): User
    {
        return (new User())->setUsername(uniqid('page-'))->setPassword('unused')
            ->setTermsAccepted(true)->setTermsAcceptedAt(new DateTimeImmutable());
    }
}
