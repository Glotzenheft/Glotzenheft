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

use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Event\RequestEvent;
use Symfony\Component\HttpKernel\Event\ResponseEvent;
use Symfony\Component\Security\Core\Authentication\Token\Storage\TokenStorageInterface;

final readonly class BrowserSession
{
    public const PUBLIC_ACTIONS = ['login', 'login_mfa', 'login_passkey', 'passkey_options',
        'register', 'register_confirm', 'reset_request', 'reset_check', 'reset_confirm'];

    public function __construct(private TokenStorageInterface $tokens, private BrowserDevices $devices) {}

    // After routing, before Symfony reads the security context.
    #[AsEventListener(priority: 10)]
    public function validate(RequestEvent $event): void
    {
        $request = $event->getRequest();
        if (!$event->isMainRequest() || !str_starts_with($request->getPathInfo(), '/api/')) {
            return;
        }
        if (!$request->isMethodSafe() && !$this->validCsrf($request)) {
            $event->setResponse(new JsonResponse(['error' => 'Invalid CSRF token'], 403));
            return;
        }
        if ($request->headers->has('Authorization') && !in_array($request->attributes->get('_route'), self::PUBLIC_ACTIONS, true)) {
            $event->setResponse(new JsonResponse(['error' => 'Unsupported credentials'], 401));
            return;
        }
        if (!$request->hasPreviousSession()) {
            return;
        }

        $this->devices->validate($request);
    }

    // Double submit on the same origin. Cross-origin custom headers are never allowed.
    private function validCsrf(Request $request): bool
    {
        $cookie = $request->cookies->get('XSRF-TOKEN', '');
        $header = $request->headers->get('X-XSRF-TOKEN', '');
        return $request->headers->get('Sec-Fetch-Site', 'same-origin') === 'same-origin'
            && preg_match('/^[a-f0-9]{64}$/D', $cookie) === 1 && hash_equals($cookie, $header);
    }

    #[AsEventListener]
    public function preventCaching(ResponseEvent $event): void
    {
        $path = $event->getRequest()->getPathInfo();
        if (str_starts_with($path, '/api/')) {
            $this->devices->attachCookie($event->getRequest(), $event->getResponse());
        }
        if (str_starts_with($path, '/api/') || str_starts_with($path, '/mobile/api/')) {
            $event->getResponse()->headers->set('Cache-Control', 'private, no-store');
        }
    }

    public function end(Request $request): void
    {
        $this->devices->forget($request);
        $this->tokens->setToken(null);
        $request->getSession()->invalidate();
    }
}
