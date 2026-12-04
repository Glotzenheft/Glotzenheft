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

namespace App\Entity\Traits;

use DateTimeImmutable;
use Doctrine\ORM\Mapping as ORM;

trait TmdbAvailabilityTrait
{
    #[ORM\Column(nullable: true)]
    private ?DateTimeImmutable $tmdbMissingSince = null;

    #[ORM\Column(length: 32, nullable: true)]
    private ?string $tmdbVerificationToken = null;

    #[ORM\Column(nullable: true)]
    private ?DateTimeImmutable $tmdbMissingConfirmedAt = null;

    public function getTmdbMissingConfirmedAt(): ?DateTimeImmutable
    {
        return $this->tmdbMissingConfirmedAt;
    }

    public function requestTmdbVerification(): ?string
    {
        if ($this->tmdbMissingSince === null || $this->tmdbVerificationToken !== null || $this->tmdbMissingConfirmedAt !== null) {
            return null;
        }

        return $this->tmdbVerificationToken = bin2hex(random_bytes(16));
    }

    public function requestArchiveToken(): ?string
    {
        if ($this->tmdbMissingConfirmedAt === null || $this->tmdbMissingSince === null || $this->tmdbVerificationToken !== null) {
            return null;
        }
        return $this->tmdbVerificationToken = bin2hex(random_bytes(16));
    }

    public function confirmTmdbAbsence(): void
    {
        $this->tmdbMissingConfirmedAt = new DateTimeImmutable();
        $this->tmdbVerificationToken = null;
    }

    public function getTmdbMissingSince(): ?DateTimeImmutable
    {
        return $this->tmdbMissingSince;
    }

    public function recordTmdbPresence(bool $present): void
    {
        if ($present) {
            $this->tmdbMissingSince = null;
            $this->tmdbVerificationToken = null;
            $this->tmdbMissingConfirmedAt = null;
        } else {
            $this->tmdbMissingSince ??= new DateTimeImmutable();
        }
    }
}
