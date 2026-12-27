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

use App\Repository\BrowserDeviceRepository;
use Doctrine\ORM\Mapping as ORM;

#[ORM\Entity(repositoryClass: BrowserDeviceRepository::class)]
#[ORM\Index(name: 'idx_device_expiry', columns: ['expires_at'])]
#[ORM\Index(name: 'idx_device_user', columns: ['user_id'])]
#[ORM\UniqueConstraint(name: 'uniq_device_token', columns: ['token_hash'])]
class BrowserDevice
{
    // Public management identifier, never accepted as a credential.
    #[ORM\Id, ORM\Column(length: 32)]
    public readonly string $id;

    #[ORM\Column]
    public readonly int $version;

    #[ORM\Column]
    public readonly int $lastActive;

    #[ORM\Column]
    public readonly int $generation;

    public function __construct(
        #[ORM\ManyToOne]
        #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
        public readonly User $user,
        #[ORM\Column(length: 64)]
        public readonly string $label,
        #[ORM\Column]
        public readonly int $createdAt,
        #[ORM\Column]
        public readonly int $expiresAt,
        #[ORM\Column(length: 64, nullable: true)]
        public readonly ?string $tokenHash,
    ) {
        $this->id = bin2hex(random_bytes(16));
        $this->version = $user->getSessionVersion();
        $this->lastActive = $createdAt;
        $this->generation = 1;
    }
}
