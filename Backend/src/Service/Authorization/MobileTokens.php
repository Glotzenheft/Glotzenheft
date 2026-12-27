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

use App\Entity\MobileDevice;
use App\Entity\User;
use App\Enum\SecurityEventType;
use App\Repository\SecurityEventRepository;
use App\Repository\MobileDeviceRepository;

/** @phpstan-type Pair array{token_type: string, access_token: string, expires_in: int, refresh_token: string, refresh_expires_in: int} */
final readonly class MobileTokens
{
    private const ACCESS_SECONDS = 600;
    private const FAMILY_SECONDS = 30 * 86400;

    public function __construct(private MobileDeviceRepository $devices, private SecurityEventRepository $events) {}

    /** @return Pair */
    public function issue(User $user, string $agent): array
    {
        $label = match (true) {
            str_contains($agent, 'Android') => 'Android',
            str_contains($agent, 'iPhone'), str_contains($agent, 'iOS') => 'iOS',
            str_contains($agent, 'iPad') => 'iPadOS',
            default => 'Mobilgerät',
        };
        $now = time();
        $pair = $this->generate();
        $this->devices->add(new MobileDevice(
            $user, $label, $now, $now + self::FAMILY_SECONDS,
            hash('sha256', $pair['access_token']), $now + self::ACCESS_SECONDS,
        ), hash('sha256', $pair['refresh_token']));

        return $pair;
    }

    /** @return Pair|null */
    public function refresh(#[\SensitiveParameter] string $refresh): ?array
    {
        $pair = $this->generate();
        $now = time();
        $remaining = $this->devices->rotate(
            hash('sha256', $refresh), hash('sha256', $pair['refresh_token']),
            hash('sha256', $pair['access_token']), $now, $now + self::ACCESS_SECONDS,
        );
        if ($remaining === null) {
            return null;
        }
        $pair['expires_in'] = min(self::ACCESS_SECONDS, $remaining);
        $pair['refresh_expires_in'] = $remaining;

        return $pair;
    }

    public function logout(User $user, string $device): void
    {
        if ($this->devices->revoke($user, $device)) {
            $this->events->record((int) $user->getId(), SecurityEventType::MOBILE_LOGOUT);
        }
    }

    /** @return Pair */
    private function generate(): array
    {
        return [
            'token_type' => 'Bearer',
            'access_token' => 'ma_'.bin2hex(random_bytes(32)),
            'expires_in' => self::ACCESS_SECONDS,
            'refresh_token' => 'mr_'.bin2hex(random_bytes(32)),
            'refresh_expires_in' => self::FAMILY_SECONDS,
        ];
    }
}
