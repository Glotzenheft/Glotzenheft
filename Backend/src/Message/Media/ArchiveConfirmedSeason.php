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

namespace App\Message\Media;

use App\Entity\Season;

final readonly class ArchiveConfirmedSeason
{
    public function __construct(public int $seasonId, public int $seriesTmdbId, public string $token) {}

    public static function forSeason(Season $season): ?self
    {
        $token = $season->requestArchiveToken();
        return $token === null ? null : new self($season->getId(), $season->getMedia()->getTmdbID(), $token);
    }
}
