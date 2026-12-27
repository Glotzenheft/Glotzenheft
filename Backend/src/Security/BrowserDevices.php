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

use App\Entity\BrowserDevice;
use App\Entity\User;
use App\Enum\SecurityEventType;
use App\Repository\SecurityEventRepository;
use App\Repository\BrowserDeviceRepository;
use Symfony\Component\HttpFoundation\Cookie;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Security\Core\Exception\BadCredentialsException;

final readonly class BrowserDevices
{
    public const COOKIE = 'GLOTZENREMEMBER';
    private const RESPONSE_COOKIE = '_device_cookie';
    private const IDLE = 3600;
    private const MAX_AGE = 86400;

    public function __construct(
        private BrowserDeviceRepository $devices,
        private SecurityEventRepository $events,
        private \App\Repository\AdminRepository $admin,
    ) {}

    public function login(Request $request, User $user, bool $remember): void
    {
        $this->forget($request);
        $now = time();
        $secret = $remember ? bin2hex(random_bytes(32)) : null;
        $policy = $this->admin->policy();
        $device = new BrowserDevice(
            $user, $this->label($request->headers->get('User-Agent', '')), $now,
            $now + ($remember ? 86400 * $policy['rememberDays'] : 60 * $policy['idle']),
            $secret === null ? null : hash('sha256', $secret),
        );
        $this->devices->add($device);
        $this->bind($request, $device, $device->generation, $secret, $policy['idle']);
    }

    public function restore(Request $request): User
    {
        $secret = $request->cookies->get(self::COOKIE, '');
        if (!preg_match('/^[a-f0-9]{64}$/D', $secret)) {
            throw new BadCredentialsException();
        }
        $device = $this->devices->findOneBy(['tokenHash' => hash('sha256', $secret)]);
        $now = time();
        if (!$device || $device->expiresAt <= $now || $device->version !== $device->user->getSessionVersion()
            || !$device->user->getAccountStatus()->allowsLogin()) {
            throw new BadCredentialsException();
        }

        $replacement = bin2hex(random_bytes(32));
        if (!$this->devices->rotate($device, hash('sha256', $replacement), $now)) {
            throw new BadCredentialsException();
        }
        $this->bind($request, $device, $device->generation + 1, $replacement, $this->admin->policy()['idle']);

        $this->events->record((int) $device->user->getId(), SecurityEventType::BROWSER_RESTORED);

        return $device->user;
    }

    private function bind(Request $request, BrowserDevice $device, int $generation, ?string $secret, int $idleMinutes): void
    {
        $session = $request->getSession();
        $session->remove('admin_grant');
        $session->set('idle_seconds', 60 * $idleMinutes);
        $session->set('device_id', $device->id);
        $session->set('device_generation', $generation);
        $session->set('signed_in', time());
        $session->set('active_at', time());
        if ($secret !== null) {
            $this->queueCookie($request, $secret, $device->expiresAt);
        }
    }

    public function validate(Request $request): void
    {
        $session = $request->getSession();
        $id = $session->get('device_id');
        $generation = $session->get('device_generation');
        $now = time();
        $end = $session->get('signed_in', 0) + self::MAX_AGE;
        $idle = $session->get('idle_seconds', self::IDLE);
        if ($now >= $end || $now - $session->get('active_at', 0) >= $idle
            || !$id || !$this->devices->valid($id, $generation, $now)) {
            $session->invalidate();
        } elseif ($request->headers->get('X-User-Activity') === '1') {
            $session->set('active_at', $now);
            $this->devices->touch($id, $generation, $now, min($end, $now + $idle));
        }
    }

    /** @return list<array{id: string, label: string, createdAt: int, lastActive: int, rememberedUntil: ?int, current: bool}> */
    public function listFor(User $user, Request $request): array
    {
        $current = $request->getSession()->get('device_id');
        $list = [];
        foreach ($this->devices->activeFor($user, time()) as $device) {
            $list[] = [
                'id' => $device['id'],
                'label' => $device['label'],
                'createdAt' => $device['createdAt'],
                'lastActive' => $device['lastActive'],
                'rememberedUntil' => $device['remembered'] ? $device['expiresAt'] : null,
                'current' => $device['id'] === $current,
            ];
        }

        return $list;
    }

    public function revoke(User $user, ?string $id): bool
    {
        return $this->devices->revoke($user, $id) > 0;
    }

    public function forget(Request $request): void
    {
        $session = $request->getSession();
        if ($id = $session->get('device_id')) {
            $this->devices->removeSession($id, $session->get('device_generation'));
        }
        if ($request->cookies->has(self::COOKIE)) {
            $this->devices->forget(hash('sha256', $request->cookies->get(self::COOKIE)));
            $this->queueCookie($request, null, 1);
        }
    }

    private function queueCookie(Request $request, ?string $value, int $expires): void
    {
        $request->attributes->set(self::RESPONSE_COOKIE, Cookie::create(
            self::COOKIE, $value, $expires, '/api', secure: $request->isSecure(),
            httpOnly: true, sameSite: Cookie::SAMESITE_LAX,
        ));
    }

    public function attachCookie(Request $request, Response $response): void
    {
        if ($cookie = $request->attributes->get(self::RESPONSE_COOKIE)) {
            $response->headers->setCookie($cookie);
        }
    }

    private function label(string $agent): string
    {
        $browser = match (true) {
            (bool) preg_match('~Edg(iOS|A)?/~', $agent) => 'Edge',
            str_contains($agent, 'OPR/') => 'Opera',
            (bool) preg_match('~Firefox/|FxiOS/~', $agent) => 'Firefox',
            (bool) preg_match('~Chrome/|CriOS/~', $agent) => 'Chrome',
            str_contains($agent, 'Safari/') => 'Safari',
            default => 'Browser',
        };
        foreach (['Android', 'iPhone', 'iPad', 'Windows', 'Macintosh', 'Linux'] as $system) {
            if (str_contains($agent, $system)) {
                return $browser.' · '.($system === 'Macintosh' ? 'macOS' : $system);
            }
        }

        return $browser;
    }
}
