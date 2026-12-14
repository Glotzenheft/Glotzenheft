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

use App\Entity\User;
use App\Repository\TracklistRepository;
use App\Repository\TracklistTagRepository;
use App\Service\Traits\EntityValidationTrait;

readonly class TracklistTagAssociationService
{
    use EntityValidationTrait;

    public function __construct(
        private TracklistRepository $tracklistRepository,
        private TracklistTagRepository $tracklistTagRepository,
        private TracklistTagCounterService $counters,
    ) {}

    public function addTagToTracklist(int $tracklistId, int $tagId, User $user): void
    {
        $this->addTagsToTracklists($tracklistId, $user, [$tagId]);
    }

    public function addTracklistToTag(int $tracklistId, int $tagId, User $user): void
    {
        $this->addTracklistsToTag($tagId, $user, [$tracklistId]);
    }

    public function addTagsToTracklists(int $tracklistId, User $user, array $tagIds): void
    {
        $this->changeTags($tracklistId, $user, $tagIds, add: true);
    }

    public function addTracklistsToTag(int $tagId, User $user, array $tracklistIds): void
    {
        $this->changeTracklists($tagId, $user, $tracklistIds, add: true);
    }

    public function removeTagFromTracklist(int $tracklistId, int $tagId, User $user): void
    {
        $this->removeTagsFromTracklist($tracklistId, $user, [$tagId]);
    }

    public function removeTracklistFromTag(int $tagId, int $tracklistId, User $user): void
    {
        $this->removeTracklistsFromTag($tagId, $user, [$tracklistId]);
    }

    public function removeTracklistsFromTag(int $tagId, User $user, array $tracklistIds): void
    {
        $this->changeTracklists($tagId, $user, $tracklistIds, add: false);
    }

    public function removeTagsFromTracklist(int $tracklistId, User $user, array $tagIds): void
    {
        $this->changeTags($tracklistId, $user, $tagIds, add: false);
    }

    /** @param int[] $tagIds */
    private function changeTags(int $tracklistId, User $user, array $tagIds, bool $add): void
    {
        $tracklist = $this->findAndValidateTracklist($tracklistId, $user, $this->tracklistRepository);
        $tags = [];
        foreach (array_unique($tagIds) as $id) {
            $tags[$id] = $this->findAndValidateTracklistTag($user, $id, $this->tracklistTagRepository);
        }
        $this->counters->changeAssociations([$tracklist], $tags, $add);
    }

    /** @param int[] $tracklistIds */
    private function changeTracklists(int $tagId, User $user, array $tracklistIds, bool $add): void
    {
        $tag = $this->findAndValidateTracklistTag($user, $tagId, $this->tracklistTagRepository);
        $tracklists = [];
        foreach (array_unique($tracklistIds) as $id) {
            $tracklists[$id] = $this->findAndValidateTracklist($id, $user, $this->tracklistRepository);
        }
        $this->counters->changeAssociations($tracklists, [$tag], $add);
    }
}
