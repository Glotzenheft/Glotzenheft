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

use App\Repository\AdminRepository;
use Symfony\Bundle\SecurityBundle\Security;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Event\RequestEvent;

final readonly class SitePolicyListener
{
    public function __construct(private AdminRepository $admin, private Security $security) {}

    #[AsEventListener(priority: 9)]
    public function expire(RequestEvent $event): void
    {
        $path = $event->getRequest()->getPathInfo();
        if ($event->isMainRequest() && preg_match('#^/(mobile/)?api/(login|admin|password-reset|auth/me)#', $path)) {
            $this->admin->expireSuspensions();
        }
    }

    #[AsEventListener(priority: 2)]
    public function maintenance(RequestEvent $event): void
    {
        $path = $event->getRequest()->getPathInfo();
        if (!$event->isMainRequest() || !preg_match('#^/(mobile/)?api/#', $path)
            || preg_match('#^/api/(site|login(?:/mfa|/passkey(?:/options)?)?|logout|auth/me)$#D', $path)
            || preg_match('#^/mobile/api/(login(?:/mfa)?|logout)$#D', $path)) {
            return;
        }
        if ($this->admin->policy()['maintenance'] && !$this->security->isGranted('ROLE_ADMIN')) {
            $event->setResponse(new JsonResponse(['error' => 'maintenance'], 503, ['Retry-After' => '300']));
        }
    }
}
