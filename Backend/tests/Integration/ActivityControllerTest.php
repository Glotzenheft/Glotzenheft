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
use App\Entity\Season;
use App\Entity\Tracklist;
use App\Entity\TracklistSeason;
use App\Entity\TracklistTag;
use App\Entity\User;
use App\Enum\MediaType;
use App\Enum\SecurityQuestions;
use App\Enum\TracklistStatus;
use App\Enum\TracklistTagType;
use App\Service\WatchActivity\WatchActivitySynchronizer;
use DateTimeImmutable;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

final class ActivityControllerTest extends WebTestCase
{
    private const string URL = '/api/activities/tracklists';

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

    public function testOwnEventsAreDerivedAndPagedByDate(): void
    {
        $id = random_int(1000000000, 2000000000);
        $series = (new Media())->setType(MediaType::TV)->setTmdbID($id)->setName('Dark')->setAdult(true)
            ->setOriginalName('Dark')->setDescription('')->setPosterPath('/media.jpg');
        $season = (new Season())->setMedia($series)->setTmdbSeasonID($id)->setName('Staffel')
            ->setOverview('')->setSeasonNumber(1)->setEpisodeCount(12)->setPosterPath('/season.jpg');
        $date = new DateTimeImmutable('2026-03-29 23:59:59');
        $completed = (new Tracklist())->setUser($this->owner)->setMedia($series)->setTracklistName('Staffel 1')
            ->setTracklistSeason((new TracklistSeason())->setSeason($season))->setStatus(TracklistStatus::COMPLETED)
            ->setStartDate(new DateTimeImmutable('2026-03-28 00:00:00'))->setFinishDate($date)
            ->setIsRewatching(false)->setRating(9)->setCustomPosterPath('/custom.jpg');
        $dropped = (new Tracklist())->setUser($this->owner)->setMedia($series)->setTracklistName('Rewatch 100%')
            ->setStatus(TracklistStatus::DROPPED)->setStartDate($date)->setFinishDate($date)->setIsRewatching(true);
        $other = (new Tracklist())->setUser($this->newUser())->setMedia($series)->setTracklistName('Other')
            ->setStatus(TracklistStatus::COMPLETED)->setStartDate($date)->setFinishDate($date)->setIsRewatching(false);
        $unfinished = (new Tracklist())->setUser($this->owner)->setMedia($series)->setTracklistName('Paused')
            ->setStatus(TracklistStatus::PAUSING)->setFinishDate($date)->setIsRewatching(false);
        $undated = (new Tracklist())->setUser($this->owner)->setMedia($series)->setTracklistName('Undated')
            ->setStatus(TracklistStatus::COMPLETED)->setIsRewatching(false);
        foreach ([$series, $season, $completed, $dropped, $other, $unfinished, $undated] as $entity) {
            $this->em->persist($entity);
        }
        $this->em->flush();
        $this->login();

        $page = $this->get(self::URL.'?items_per_page=1');
        self::assertSame(4, $page['total_results']);
        self::assertSame(4, $page['total_pages']);
        self::assertSame(['dropped'], array_column($page['results'], 'eventType'));
        self::assertSame([['day' => '2026-03-29', 'started' => 1, 'completed' => 1, 'dropped' => 1]], $page['days']);
        $next = $this->get(self::URL.'?items_per_page=1&user_activity_page=2');
        self::assertSame(['started'], array_column($next['results'], 'eventType'));
        self::assertSame($page['days'], $next['days']);
        self::assertSame($dropped->getId(), $next['results'][0]['tracklistId']);

        $all = $this->get(self::URL.'?search=darK&media_type=tv&sort_order=asc');
        self::assertSame(['started', 'completed', 'started', 'dropped'], array_column($all['results'], 'eventType'));
        self::assertSame('2026-03-28 00:00:00', $all['results'][0]['date']);
        self::assertSame('/custom.jpg', $all['results'][0]['customPosterPath']);
        self::assertSame('/season.jpg', $all['results'][0]['seasonPosterPath']);
        self::assertTrue($all['results'][0]['mediaAdult']);
        self::assertSame('/media.jpg', $all['results'][0]['mediaPosterPath']);
        self::assertSame(9, $all['results'][0]['rating']);
        self::assertSame(0, $this->get(self::URL.'?media_type=movie')['total_results']);
        self::assertSame(2, $this->get(self::URL.'?search=%25')['total_results']);
        self::assertSame(1, $this->get(self::URL.'?event_type=dropped&is_rewatching=true')['total_results']);
        self::assertSame(0, $this->get(self::URL.'?event_type=dropped&is_rewatching=false')['total_results']);
        $day = $this->get(self::URL.'?date_from=2026-03-29&date_to=2026-03-29&event_type=started');
        self::assertSame([$dropped->getId()], array_column($day['results'], 'tracklistId'));
        self::assertSame(0, $day['days'][0]['dropped']);
        self::assertSame(1, $this->get(self::URL.'?date_to=2026-03-28')['total_results']);
        self::assertSame([], $this->get(self::URL.'?user_activity_page=2')['days']);

        $this->em->find(Tracklist::class, $completed->getId())->setStatus(TracklistStatus::WATCHING);
        $this->em->flush();
        self::assertSame(0, $this->get(self::URL.'?event_type=completed')['total_results']);
        self::assertSame(2, $this->get(self::URL.'?event_type=started')['total_results']);
    }

    public function testAuthenticationAndValidation(): void
    {
        $this->client->request('GET', self::URL);
        self::assertResponseStatusCodeSame(401);
        $this->login();
        foreach (['items_per_page=0', 'user_activity_page=0', 'event_type=unknown', 'date_from=2026-02-30',
            'date_from=2026-03-02&date_to=2026-03-01'] as $query) {
            $this->client->request('GET', self::URL.'?'.$query);
            self::assertResponseStatusCodeSame(422, $query);
        }
    }

    public function testWatchActivityRoutesReturnTheSameMovieAndDay(): void
    {
        $movie = (new Media())->setName('Arrival')->setAdult(true)->setOriginalName('Arrival')->setDescription('')
            ->setType(MediaType::Movie)->setTmdbID(random_int(1000000000, 2000000000))->setRuntime(116);
        $tag = (new TracklistTag())->setUser($this->owner)->setTracklistTagType(TracklistTagType::OTHER)
            ->setTagName('Test')->setSlug('test')->setIsSpoiler(false)->setIsAdult(false);
        $tracklist = (new Tracklist())->setUser($this->owner)->setMedia($movie)->setTracklistName('Kino')
            ->setStatus(TracklistStatus::COMPLETED)->setFinishDate(new DateTimeImmutable('2026-03-29 12:00:00'))
            ->setIsRewatching(true)->addTracklistTag($tag);
        foreach ([$movie, $tag, $tracklist] as $entity) {
            $this->em->persist($entity);
        }
        self::getContainer()->get(WatchActivitySynchronizer::class)->flush($tracklist);
        $this->login();

        $legacy = $this->get('/api/user-activities');
        self::assertSame([$tracklist->getId()], array_column($legacy['results'], 'tracklistID'));
        self::assertTrue($legacy['results'][0]['isRewatching']);
        self::assertTrue($legacy['results'][0]['mediaAdult']);
        self::assertSame(116, $legacy['days'][0]['minutes']);
        self::assertSame($legacy, $this->get('/api/activities/watch'));
        self::assertSame($legacy, $this->get('/api/movie/'.$movie->getId().'/activities'));
        self::assertSame($legacy, $this->get('/api/tags/'.$tag->getId().'/activities'));
        self::assertSame([], $this->get('/api/tv/'.$movie->getId().'/activities')['results']);
        self::assertSame(['completed'], array_column($this->get(self::URL)['results'], 'eventType'));
    }
}
