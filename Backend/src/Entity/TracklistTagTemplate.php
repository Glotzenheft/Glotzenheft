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

namespace App\Entity;

use App\Repository\TracklistTagTemplateRepository;
use DateTimeImmutable;
use DateTimeZone;
use Doctrine\Common\Collections\ArrayCollection;
use Doctrine\Common\Collections\Collection;
use Doctrine\ORM\Mapping as ORM;

#[ORM\Entity(repositoryClass: TracklistTagTemplateRepository::class)]
#[ORM\UniqueConstraint(name: 'uniq_tag_template_name', columns: ['user_id', 'name'])]
class TracklistTagTemplate
{
    #[ORM\Id, ORM\GeneratedValue, ORM\Column]
    public private(set) int $id;

    #[ORM\Column(length: 100)]
    public string $name;

    #[ORM\Column(type: 'text', nullable: true)]
    public ?string $description = null;

    #[ORM\Column(length: 7, nullable: true)]
    public ?string $color = null;

    #[ORM\Column(nullable: true)]
    public private(set) ?DateTimeImmutable $createdAt;

    #[ORM\Column(nullable: true)]
    public private(set) ?DateTimeImmutable $updatedAt = null;

    /** @var Collection<int, TracklistTag> */
    #[ORM\ManyToMany(targetEntity: TracklistTag::class)]
    #[ORM\JoinTable(name: 'tracklist_tag_template_tag')]
    #[ORM\JoinColumn(name: 'template_id', onDelete: 'CASCADE')]
    #[ORM\InverseJoinColumn(name: 'tag_id', onDelete: 'CASCADE')]
    private Collection $tags;

    public function __construct(
        #[ORM\ManyToOne]
        #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
        private User $user,
    ) {
        $this->createdAt = new DateTimeImmutable('now', new DateTimeZone('Europe/Berlin'));
        $this->tags = new ArrayCollection();
    }

    /** @return list<TracklistTag> */
    public function visibleTags(): array
    {
        return $this->tags->filter(fn(TracklistTag $tag) =>
            !$this->user->isSfwMode() || !$tag->isAdult()
        )->getValues();
    }

    /** @param list<TracklistTag> $selection */
    public function replaceVisibleTags(array $selection): void
    {
        if (isset($this->id)) {
            $this->updatedAt = new DateTimeImmutable('now', new DateTimeZone('Europe/Berlin'));
        }
        // Hidden associations must survive edits made in SFW mode.
        foreach ($this->visibleTags() as $tag) {
            if (!in_array($tag, $selection, true)) $this->tags->removeElement($tag);
        }
        foreach ($selection as $tag) {
            if (!$this->tags->contains($tag)) $this->tags->add($tag);
        }
    }
}
