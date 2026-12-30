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
use App\Enum\TracklistStatus;
use App\Enum\TracklistTagType;
use App\Model\Request\TracklistTag\CreateTracklistTagRequestDto;
use App\Service\Tracklist\TracklistService;
use App\Service\TracklistTag\TracklistTagAssociationService;
use App\Service\TracklistTag\TracklistTagCounterService;
use App\Service\TracklistTag\TracklistTagService;
use DateTimeImmutable;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;

final class TracklistTagCounterTest extends KernelTestCase
{
    public function testAssociationChangesRepairAndTracklistDeletion(): void
    {
        $em = self::getContainer()->get(EntityManagerInterface::class);
        $db = $em->getConnection();
        $counters = self::getContainer()->get(TracklistTagCounterService::class);
        $links = self::getContainer()->get(TracklistTagAssociationService::class);
        $tracklists = self::getContainer()->get(TracklistService::class);
        $service = self::getContainer()->get(TracklistTagService::class);
        $em->beginTransaction();
        try {
            $user = (new User())->setUsername(uniqid('counter-'))->setPassword('unused')
                ->setTermsAccepted(true)->setTermsAcceptedAt(new DateTimeImmutable());
            $media = (new Media())->setType(MediaType::Movie)->setTmdbID(random_int(1000000000, 2000000000))
                ->setName('Test')->setOriginalName('Test')->setDescription('');
            $tag = (new TracklistTag())->setUser($user)->setTracklistTagType(TracklistTagType::OTHER)
                ->setTagName('Test')->setSlug('test')->setIsSpoiler(false)->setIsAdult(false);
            $first = (new Tracklist())->setUser($user)->setMedia($media)->setTracklistName('First')
                ->setStatus(TracklistStatus::PLAN_TO_WATCH)->setIsRewatching(false);
            $second = (new Tracklist())->setUser($user)->setMedia($media)->setTracklistName('Second')
                ->setStatus(TracklistStatus::PLAN_TO_WATCH)->setIsRewatching(false);
            foreach ([$user, $media, $tag, $first, $second] as $entity) {
                $em->persist($entity);
            }
            $em->flush();
            $firstId = $first->getId();
            $secondId = $second->getId();
            $tagId = $tag->getId();
            $links->addTracklistsToTag($tagId, $user, [$secondId, $firstId, $firstId]);
            $links->addTagToTracklist($firstId, $tagId, $user);
            self::assertSame(2, $tag->getTracklistCounter());
            self::assertSame(0, $counters->synchronizeCounters($user->getId(), true));

            $links->removeTagFromTracklist($firstId, $tagId, $user);
            $links->removeTracklistFromTag($tagId, $firstId, $user);
            self::assertSame(1, $tag->getTracklistCounter());
            $links->addTracklistToTag($firstId, $tagId, $user);
            self::assertSame(2, $tag->getTracklistCounter());

            $created = $service->createTracklistTag($user, new CreateTracklistTagRequestDto(
                tagName: 'Drama', tracklistTagType: TracklistTagType::GENRE, tracklistId: $firstId
            ));
            self::assertSame(1, $created->tracklistCounter);
            self::assertCount(1, $created->tracklists);
            $statistics = $service->getTracklistTagWithTracklists($user, $created->id)->statistics;
            self::assertNotNull($statistics);
            self::assertSame(1, $statistics->totalTracklists);
            self::assertSame(1, $statistics->statusDistribution[TracklistStatus::PLAN_TO_WATCH->value]);
            self::assertSame(1, $statistics->unratedTracklists);
            self::assertNull($statistics->averageRating);
            $em->getConnection()->update('feature_rule', ['settings' => '{"state":"disabled"}'], ['feature_key' => 'tags.statistics']);
            $restricted = $service->getTracklistTagWithTracklists($user, $created->id);
            self::assertNull($restricted->statistics);
            self::assertCount(1, $restricted->tracklists);
            foreach ($service->getAllTracklistTagsWithTracklists($user) as $item) {
                self::assertNull($item->statistics);
            }
            $links->removeTagsFromTracklist($firstId, $user, [$tagId, $created->id, $tagId]);
            self::assertSame(1, $tag->getTracklistCounter());
            self::assertSame(0, $counters->synchronizeCounters($user->getId(), true));
            $links->addTagsToTracklists($firstId, $user, [$created->id, $tagId]);
            $links->removeTracklistsFromTag($tagId, $user, [$firstId, $secondId]);
            self::assertSame(0, $tag->getTracklistCounter());
            $links->addTracklistsToTag($tagId, $user, [$firstId, $secondId]);

            $tracklists->deleteTracklist($firstId, $user);
            self::assertSame(1, $tag->getTracklistCounter());
            self::assertSame(0, $counters->synchronizeCounters($user->getId(), true));

            $db->update('tracklist_tag', ['tracklist_counter' => 9], ['id' => $tag->getId()]);
            self::assertSame(1, $counters->synchronizeCounters($user->getId(), true));
            self::assertSame(1, $counters->synchronizeCounters($user->getId(), false));
            self::assertSame(0, $counters->synchronizeCounters($user->getId(), false));

            $userId = $user->getId();
            $em->clear();
            $mediaTracklists = $em->getRepository(Tracklist::class)
                ->findTracklistsByUserAndMediaWithSeasonsEpisodesAndTags($user, $media);
            self::assertCount(1, $mediaTracklists);
            self::assertSame(1, $mediaTracklists[0]->getTracklistTags()->first()->getTracklistCounter());
            $em->clear();
            $overview = $service->getTagOverview($em->find(User::class, $userId));
            self::assertSame(1, $overview->tagsByType['other'][0]->tracklistCounter);

            self::assertSame(0, $overview->tagsByType['genre'][0]->tracklistCounter);
            $em->beginTransaction();
            $links->removeTracklistFromTag($tagId, $secondId, $em->find(User::class, $userId));
            self::assertSame(0, $em->find(TracklistTag::class, $tagId)->getTracklistCounter());
            $em->rollback();
            $em->clear();
            self::assertSame(1, $em->find(TracklistTag::class, $tagId)->getTracklistCounter());
            self::assertSame(0, $counters->synchronizeCounters($userId, true));

            $tracklists->deleteTracklist($secondId, $em->find(User::class, $userId));
            $em->clear();
            $overview = $service->getTagOverview($em->find(User::class, $userId));
            self::assertSame(0, $overview->tagsByType['other'][0]->tracklistCounter);
        } finally {
            $em->rollback();
        }
    }
}
