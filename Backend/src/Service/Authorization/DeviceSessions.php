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

namespace App\Service\Authorization;

use App\Entity\User;
use App\Enum\SecurityEventType;
use App\Repository\SecurityEventRepository;
use App\Repository\MobileDeviceRepository;
use App\Security\BrowserDevices;
use Doctrine\DBAL\Connection;
use Symfony\Component\HttpFoundation\Request;

final readonly class DeviceSessions
{
    public function __construct(
        private BrowserDevices $browsers,
        private MobileDeviceRepository $mobile,
        private Connection $connection,
        private SecurityEventRepository $events,
    ) {}

    /** @return list<array{id: string, label: string, createdAt: int, lastActive: int, current: bool, rememberedUntil: ?int, mobileUntil?: int}> */
    public function listFor(User $user, Request $request): array
    {
        $devices = $this->browsers->listFor($user, $request);
        foreach ($this->mobile->activeFor($user, time()) as $device) {
            $devices[] = [
                'id' => 'm_'.$device['id'],
                'label' => 'Mobile App · '.$device['label'],
                'createdAt' => $device['createdAt'],
                'lastActive' => $device['lastActive'],
                'current' => false,
                'rememberedUntil' => null,
                'mobileUntil' => $device['expiresAt'],
            ];
        }

        return $devices;
    }

    public function revoke(User $user, ?string $id): bool
    {
        if ($id !== null) {
            $mobile = str_starts_with($id, 'm_');
            $revoked = $mobile
                ? $this->mobile->revoke($user, substr($id, 2)) > 0
                : $this->browsers->revoke($user, $id);
            if ($revoked) {
                $this->events->record((int) $user->getId(), $mobile
                    ? SecurityEventType::MOBILE_REVOKED : SecurityEventType::BROWSER_REVOKED);
            }

            return $revoked;
        }

        return $this->connection->transactional(function () use ($user): bool {
            $this->mobile->revoke($user, null);
            $this->browsers->revoke($user, null);
            $this->events->record((int) $user->getId(), SecurityEventType::ALL_REVOKED);

            return true;
        });
    }
}
