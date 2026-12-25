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

namespace App\Service\TracklistTag;

use App\Entity\Tracklist;
use App\Entity\User;
use App\Entity\TracklistTag;
use App\Repository\TracklistTagRepository;
use Doctrine\DBAL\LockMode;
use Doctrine\ORM\EntityManagerInterface;

final readonly class TracklistTagCounterService
{
    public function __construct(
        private EntityManagerInterface $em,
        private TracklistTagRepository $tags,
    ) {}

    /** @return array<int, int>|null Null uses the persisted counters. */
    public function visibleCounts(User $user): ?array
    {
        return $user->isSfwMode() ? $this->tags->visibleTracklistCounts($user) : null;
    }

    /**
     * The caller validates ownership of all entities before starting a batch.
     * @param Tracklist[] $tracklists
     * @param TracklistTag[] $tags
     */
    public function changeAssociations(array $tracklists, array $tags, bool $add): void
    {
        // Acquire locks in a stable order before inspecting any membership.
        ksort($tracklists);
        ksort($tags);
        $this->em->wrapInTransaction(function () use ($tracklists, $tags, $add): void {
            foreach ($tracklists as $tracklist) {
                $this->em->refresh($tracklist, LockMode::PESSIMISTIC_WRITE);
            }

            foreach ($tags as $tag) {
                $delta = 0;
                foreach ($tracklists as $tracklist) {
                    if ($tracklist->getTracklistTags()->contains($tag) === $add) {
                        continue;
                    }
                    if ($add) {
                        $tracklist->addTracklistTag($tag);
                        ++$delta;
                    } else {
                        $tracklist->removeTracklistTag($tag);
                        --$delta;
                    }
                }
                if ($delta !== 0) {
                    $this->adjust($tag, $delta);
                }
            }
        });
    }

    public function createLinkedTag(TracklistTag $tag, Tracklist $tracklist): void
    {
        $this->em->wrapInTransaction(function () use ($tag, $tracklist): void {
            $this->em->lock($tracklist, LockMode::PESSIMISTIC_WRITE);
            $tracklist->addTracklistTag($tag);
            $this->em->persist($tag);
            $this->em->flush();
            $this->adjust($tag, 1);
        });
    }

    /** Called within the transaction that removes the tracklist. */
    public function decrementForTracklistDeletion(Tracklist $tracklist): void
    {
        $this->em->refresh($tracklist, LockMode::PESSIMISTIC_WRITE);
        $tags = $tracklist->getTracklistTags()->toArray();
        usort($tags, static fn(TracklistTag $a, TracklistTag $b) => $a->getId() <=> $b->getId());
        foreach ($tags as $tag) {
            $this->adjust($tag, -1);
        }
    }

    private function adjust(TracklistTag $tag, int $delta): void
    {
        $this->tags->adjustTracklistCounter($tag->getId(), $delta);
        $this->em->refresh($tag);
    }

    public function synchronizeCounters(?int $userId, bool $dryRun): int
    {
        return $this->tags->syncTracklistCounters($userId, $dryRun);
    }
}
