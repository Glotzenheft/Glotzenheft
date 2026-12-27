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

namespace App\Security;

use App\Repository\MobileDeviceRepository;
use Symfony\Component\HttpFoundation\RequestStack;
use Symfony\Component\Security\Core\Exception\BadCredentialsException;
use Symfony\Component\Security\Http\AccessToken\AccessTokenHandlerInterface;
use Symfony\Component\Security\Http\Authenticator\Passport\Badge\UserBadge;

final readonly class MobileAccessHandler implements AccessTokenHandlerInterface
{
    public const DEVICE = '_authenticated_mobile_device';

    public function __construct(private MobileDeviceRepository $devices, private RequestStack $requests) {}

    public function getUserBadgeFrom(#[\SensitiveParameter] string $accessToken): UserBadge
    {
        if (!preg_match('/^ma_[a-f0-9]{64}$/D', $accessToken)) {
            throw new BadCredentialsException();
        }
        $device = $this->devices->authenticate(hash('sha256', $accessToken), time());
        if (!$device) {
            throw new BadCredentialsException();
        }

        $this->requests->getCurrentRequest()?->attributes->set(self::DEVICE, $device->id);

        return new UserBadge($device->user->getUserIdentifier(), static fn () => $device->user);
    }
}
