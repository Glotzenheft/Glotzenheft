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

namespace App\Controller\API\Authorization;

use App\Entity\User;
use App\Service\Authorization\AccountMailer;
use Symfony\Component\DependencyInjection\Attribute\Target;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Mailer\Exception\TransportExceptionInterface;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

final readonly class MailTestController
{
    #[Route('/api/dev/mail-test', methods: ['POST'], env: ['dev', 'test'], format: 'json')]
    public function __invoke(
        #[CurrentUser] User $user,
        AccountMailer $mailer,
        #[Target('mail_test')] RateLimiterFactoryInterface $limiter,
    ): Response {
        if (!$limiter->create((string) $user->getId())->consume()->isAccepted()) {
            return new JsonResponse(['error' => 'mail_test_limit'], 429);
        }
        try {
            $mailer->sendLocalTest();
        } catch (TransportExceptionInterface) {
            return new JsonResponse(['error' => 'mailpit_unavailable'], 503);
        }

        return new Response(status: 204);
    }
}
