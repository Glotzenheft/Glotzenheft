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
use App\Model\Request\User\RequestEmailDto;
use App\Model\Request\User\ManageEmailDto;
use App\Model\Request\User\VerifyEmailDto;
use App\Repository\AccountEmailRepository;
use App\Service\Authorization\EmailVerification;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

#[Route('/api/auth/email', format: 'json')]
final readonly class AccountEmailController
{
    #[Route('', methods: ['GET'])]
    public function status(#[CurrentUser] User $user, AccountEmailRepository $emails): JsonResponse
    {
        $row = $emails->find((int) $user->getId());
        $active = ($row['expires_at'] ?? 0) > time();
        return new JsonResponse([
            'address' => $row['address'] ?? null,
            'pending' => $active ? $row['pending'] : null,
            'purpose' => $active ? $row['purpose'] : null,
            'protected' => (bool) ($row['require_email_code'] ?? false),
            'retryAfter' => $active ? max(0, $row['expires_at'] - 540 - time()) : 0,
        ], headers: ['Cache-Control' => 'private, no-store']);
    }

    #[Route('/request', methods: ['POST'])]
    public function request(
        Request $request,
        #[CurrentUser] User $user,
        #[MapRequestPayload(acceptFormat: 'json')] RequestEmailDto $data,
        EmailVerification $verification,
    ): Response {
        return new Response(status: $verification->request($user, $data, $request));
    }

    #[Route('/manage', methods: ['POST'])]
    public function manage(
        Request $request,
        #[CurrentUser] User $user,
        #[MapRequestPayload(acceptFormat: 'json')] ManageEmailDto $data,
        EmailVerification $verification,
    ): Response {
        return new Response(status: $verification->manage($user, $data, $request));
    }

    #[Route('/cancel', methods: ['POST'])]
    public function cancel(#[CurrentUser] User $user, EmailVerification $verification): Response
    {
        $verification->cancel((int) $user->getId());
        return new Response(status: 204);
    }

    #[Route('/resend', methods: ['POST'])]
    public function resend(Request $request, #[CurrentUser] User $user, EmailVerification $verification): Response
    {
        return new Response(status: $verification->resend((int) $user->getId(), $request));
    }

    #[Route('/verify', methods: ['POST'])]
    public function verify(
        Request $request,
        #[CurrentUser] User $user,
        #[MapRequestPayload(acceptFormat: 'json')] VerifyEmailDto $data,
        EmailVerification $verification,
    ): Response {
        return new Response(status: $verification->verify((int) $user->getId(), $data->code, $data->purpose, $request));
    }
}
