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

namespace App\EventListener;

use App\Entity\BrowserDevice;
use App\Entity\MobileDevice;
use App\Entity\User;
use App\Enum\SecurityEventType;
use App\Repository\SecurityEventRepository;
use Doctrine\Bundle\DoctrineBundle\Attribute\AsEntityListener;
use Doctrine\ORM\Event\PreUpdateEventArgs;
use Doctrine\ORM\Events;

#[AsEntityListener(event: Events::postPersist, entity: BrowserDevice::class)]
#[AsEntityListener(event: Events::postPersist, entity: MobileDevice::class)]
#[AsEntityListener(event: Events::preUpdate, entity: User::class)]
final readonly class SecurityHistoryListener
{
    public function __construct(private SecurityEventRepository $events) {}

    public function postPersist(BrowserDevice|MobileDevice $device): void
    {
        $this->events->record((int) $device->user->getId(), $device instanceof BrowserDevice
            ? SecurityEventType::BROWSER_LOGIN : SecurityEventType::MOBILE_LOGIN);
    }

    public function preUpdate(User $user, PreUpdateEventArgs $change): void
    {
        foreach ([
            'roles' => SecurityEventType::ROLES_CHANGED,
            'accountStatus' => SecurityEventType::STATUS_CHANGED,
            'password' => SecurityEventType::PASSWORD_CHANGED,
        ] as $field => $type) {
            if ($change->hasChangedField($field)) {
                $this->events->record((int) $user->getId(), $type);
            }
        }
    }
}
