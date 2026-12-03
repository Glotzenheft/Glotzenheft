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

use App\Entity\Traits\TimestampsTrait;
use App\Entity\Traits\TmdbAvailabilityTrait;
use App\Repository\EpisodeRepository;
use DateTimeInterface;
use Doctrine\Common\Collections\ArrayCollection;
use Doctrine\Common\Collections\Collection;
use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Component\Serializer\Annotation\Groups;
use Symfony\Component\Serializer\Attribute\Context;

#[ORM\Entity(repositoryClass: EpisodeRepository::class)]
#[ORM\UniqueConstraint(name: 'uniq_episode_tmdb_id', columns: ['tmdb_episode_id'])]
#[ORM\HasLifecycleCallbacks]
class Episode
{
    use TimestampsTrait;
    use TmdbAvailabilityTrait;

    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    #[Groups(['media_details', 'tracklist_details', 'tracklist_episodes', 'tracklist_episode'])]
    private ?int $id = null;

    #[ORM\Column]
    #[Groups(['media_details'])]
    private ?int $tmdbEpisodeID = null;

    #[ORM\Column(length: 255)]
    #[Groups(['media_details', 'tracklist_episodes'])]
    private ?string $name = null;

    #[ORM\Column(type: Types::TEXT)]
    #[Groups(['media_details'])]
    private ?string $overview = null;

    #[ORM\Column]
    #[Groups(['media_details', 'tracklist_details', 'tracklist_episodes', 'tracklist_episode'])]
    private ?int $episodeNumber = null;

    #[ORM\Column]
    #[Groups(['media_details', 'tracklist_episodes'])]
    private ?int $runtime = null;

    #[ORM\Column(type: Types::DATE_MUTABLE, nullable: true)]
    #[Groups(['media_details', 'tracklist_episodes'])]
    #[Context(['datetime_format' => 'Y-m-d'])]
    private ?DateTimeInterface $airDate = null;

    #[ORM\OneToMany(targetEntity: TracklistEpisode::class, mappedBy: 'episode', cascade: ['persist'], orphanRemoval: true)]
    private Collection $tracklistEpisodes;

    #[ORM\Column(length: 255, nullable: true)]
    #[Groups(['media_details', 'tracklist_episodes'])]
    private ?string $stillPath = null;

    #[ORM\ManyToOne(inversedBy: 'episodes')]
    #[ORM\JoinColumn(nullable: false)]
    private ?Season $season = null;

    #[ORM\Column(options: ['default' => 0])]
    private float $voteAverage = 0.0;

    #[ORM\Column(options: ['default' => 0])]
    private int $voteCount = 0;

    /**
     * @var Collection<int, WatchActivity>
     */
    #[ORM\OneToMany(targetEntity: WatchActivity::class, mappedBy: 'episode')]
    private Collection $watchActivities;

    public function __construct()
    {
        $this->tracklistEpisodes = new ArrayCollection();
        $this->watchActivities = new ArrayCollection();
    }

    public function getId(): ?int
    {
        return $this->id;
    }

    public function getTmdbEpisodeID(): ?int
    {
        return $this->tmdbEpisodeID;
    }

    public function setTmdbEpisodeID(int $tmdbEpisodeID): static
    {
        $this->tmdbEpisodeID = $tmdbEpisodeID;

        return $this;
    }

    public function getName(): ?string
    {
        return $this->name;
    }

    public function setName(string $name): static
    {
        $this->name = $name;

        return $this;
    }

    public function getOverview(): ?string
    {
        return $this->overview;
    }

    public function setOverview(string $overview): static
    {
        $this->overview = $overview;

        return $this;
    }

    public function getEpisodeNumber(): ?int
    {
        return $this->episodeNumber;
    }

    public function setEpisodeNumber(int $episodeNumber): static
    {
        $this->episodeNumber = $episodeNumber;

        return $this;
    }

    public function getRuntime(): ?int
    {
        return $this->runtime;
    }

    public function setRuntime(int $runtime): static
    {
        $this->runtime = $runtime;

        return $this;
    }

    public function getAirDate(): ?DateTimeInterface
    {
        return $this->airDate;
    }

    public function setAirDate(?DateTimeInterface $airDate): static
    {
        $this->airDate = $airDate;

        return $this;
    }

    /**
     * @return Collection<int, TracklistEpisode>
     */
    public function getTracklistEpisodes(): Collection
    {
        return $this->tracklistEpisodes;
    }

    public function addTracklistEpisode(TracklistEpisode $tracklistEpisode): static
    {
        if (!$this->tracklistEpisodes->contains($tracklistEpisode))
        {
            $this->tracklistEpisodes->add($tracklistEpisode);
            $tracklistEpisode->setEpisode($this);
        }

        return $this;
    }

    public function removeTracklistEpisode(TracklistEpisode $tracklistEpisode): static
    {
        $this->tracklistEpisodes->removeElement($tracklistEpisode);

        return $this;
    }

    public function getStillPath(): ?string
    {
        return $this->stillPath;
    }

    public function setStillPath(?string $stillPath): static
    {
        $this->stillPath = $stillPath;

        return $this;
    }

    public function requestArchiveToken(): ?string
    {
        if ($this->getTmdbMissingConfirmedAt() === null || $this->getTmdbMissingSince() === null
            || $this->tmdbVerificationToken !== null || $this->season->getTmdbMissingSince() !== null) {
            return null;
        }
        return $this->tmdbVerificationToken = bin2hex(random_bytes(16));
    }

    public function isAvailableForTracking(): bool
    {
        return $this->getTmdbMissingSince() === null && $this->season?->getTmdbMissingSince() === null;
    }

    public function getSeason(): ?Season
    {
        return $this->season;
    }

    public function setSeason(?Season $season): static
    {
        $this->season = $season;

        return $this;
    }

    public function getVoteAverage(): float
    {
        return $this->voteAverage;
    }

    public function setVoteAverage(float $voteAverage): static
    {
        $this->voteAverage = $voteAverage;

        return $this;
    }

    public function getVoteCount(): int
    {
        return $this->voteCount;
    }

    public function setVoteCount(int $voteCount): static
    {
        $this->voteCount = $voteCount;

        return $this;
    }

    /**
     * @return Collection<int, WatchActivity>
     */
    public function getWatchActivities(): Collection
    {
        return $this->watchActivities;
    }

    public function addWatchActivity(WatchActivity $watchActivity): static
    {
        if (!$this->watchActivities->contains($watchActivity)) {
            $this->watchActivities->add($watchActivity);
            $watchActivity->setEpisode($this);
        }

        return $this;
    }

    public function removeWatchActivity(WatchActivity $watchActivity): static
    {
        if ($this->watchActivities->removeElement($watchActivity)) {
            // set the owning side to null (unless already changed)
            if ($watchActivity->getEpisode() === $this) {
                $watchActivity->setEpisode(null);
            }
        }

        return $this;
    }
}
