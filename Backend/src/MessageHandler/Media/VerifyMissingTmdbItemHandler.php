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

namespace App\MessageHandler\Media;

use App\Entity\Episode;
use App\Entity\Season;
use App\Message\Media\ArchiveConfirmedEpisode;
use App\Message\Media\ArchiveConfirmedSeason;
use App\Message\Media\VerifyMissingTmdbItem;
use App\Repository\MediaRepository;
use App\Service\TMDB\TVSeries\TmdbAvailabilityVerifier;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\Messenger\Attribute\AsMessageHandler;
use Symfony\Component\Messenger\MessageBusInterface;

#[AsMessageHandler]
final readonly class VerifyMissingTmdbItemHandler
{
    public function __construct(
        private EntityManagerInterface $entityManager,
        private MediaRepository $mediaRepository,
        private TmdbAvailabilityVerifier $verifier,
        private MessageBusInterface $bus,
    ) {}

    public function __invoke(VerifyMissingTmdbItem $message): void
    {
        $item = $this->pendingItem($message);
        if ($item === null) {
            return;
        }

        $season = $item instanceof Episode ? $item->getSeason() : $item;
        $seriesId = $season->getMedia()->getTmdbID();
        $present = $this->verifier->isPresent($item);

        // Only serialize the write with the foreground sync. TMDB requests can take seconds.
        $this->mediaRepository->withTvSeriesSyncLock($seriesId, function () use ($message, $present): void {
            $item = $this->pendingItem($message);
            if ($item === null) {
                return;
            }

            if ($present) {
                $item->recordTmdbPresence(true);
                if ($item instanceof Episode) {
                    $season = $item->getSeason();
                    $this->entityManager->refresh($season);
                    $visible = $this->entityManager->getRepository(Episode::class)->count([
                        'season' => $season, 'tmdbMissingSince' => null,
                    ]);
                    $season->setEpisodeCount($visible + 1); // The restored episode is still marked in SQL until flush.
                }
            } else {
                $item->confirmTmdbAbsence();
                $archive = $item instanceof Episode
                    ? ArchiveConfirmedEpisode::forEpisode($item)
                    : ArchiveConfirmedSeason::forSeason($item);
                if ($archive !== null) {
                    // The Doctrine transport and the confirmation share the same transaction.
                    $this->entityManager->wrapInTransaction(fn () => $this->bus->dispatch($archive));
                    return;
                }
            }
            $this->entityManager->flush();
        });
    }

    private function pendingItem(VerifyMissingTmdbItem $message): Episode|Season|null
    {
        $item = $this->entityManager->getRepository($message->isEpisode ? Episode::class : Season::class)
            ->findOneBy(['id' => $message->localId, 'tmdbVerificationToken' => $message->token]);

        return $item?->getTmdbMissingSince() !== null ? $item : null;
    }
}
