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

use App\Message\Media\ArchiveConfirmedEpisode;
use App\Repository\ArchivedEpisodeRepository;
use App\Repository\MediaRepository;
use Symfony\Component\Messenger\Attribute\AsMessageHandler;

#[AsMessageHandler]
final readonly class ArchiveConfirmedEpisodeHandler
{
    public function __construct(
        private MediaRepository $mediaRepository,
        private ArchivedEpisodeRepository $archive,
    ) {}

    public function __invoke(ArchiveConfirmedEpisode $message): void
    {
        $this->mediaRepository->withTvSeriesSyncLock($message->seriesTmdbId, function () use ($message): void {
            $this->archive->archiveEpisode($message->episodeId, $message->token);
        });
    }
}
