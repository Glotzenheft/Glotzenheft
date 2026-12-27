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
use App\Model\Request\User\LoginRequestDto;
use App\Model\Request\User\MobileRefreshDto;
use App\Model\Request\User\MfaProofDto;
use App\Security\MobileAccessHandler;
use App\Service\Authorization\AuthorizationService;
use App\Service\Authorization\CredentialLimiter;
use App\Service\Authorization\MobileTokens;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

#[Route('/mobile/api', format: 'json', stateless: true)]
final readonly class MobileController
{
    public function __construct(private MobileTokens $tokens) {}

    #[Route('/login', methods: ['POST'])]
    public function login(
        Request $request,
        AuthorizationService $accounts,
        #[MapRequestPayload(acceptFormat: 'json')] LoginRequestDto $data,
    ): JsonResponse {
        $user = $accounts->loginUser($data, $request->getClientIp() ?? 'unknown', 'mobile');
        if ($user instanceof \App\Service\Authorization\BlockedLogin) {
            return new JsonResponse($user, 403);
        }
        if (is_string($user)) {
            return new JsonResponse(['challenge' => $user], 202);
        }
        if (!$user) {
            return new JsonResponse(['error' => 'Invalid credentials'], 401);
        }

        return new JsonResponse($this->tokens->issue($user, $request->headers->get('User-Agent', '')));
    }

    #[Route('/login/mfa', methods: ['POST'])]
    public function secondFactor(
        Request $request,
        AuthorizationService $accounts,
        #[MapRequestPayload(acceptFormat: 'json')] MfaProofDto $proof,
    ): JsonResponse {
        $result = $accounts->secondFactor($proof, $request->getClientIp() ?? 'unknown', 'mobile');
        if (!$result) {
            return new JsonResponse(['error' => 'Invalid proof'], 401);
        }
        return new JsonResponse($this->tokens->issue($result['user'], $request->headers->get('User-Agent', '')));
    }

    #[Route('/refresh', methods: ['POST'])]
    public function refresh(
        Request $request,
        CredentialLimiter $limits,
        #[MapRequestPayload(acceptFormat: 'json')] MobileRefreshDto $data,
    ): JsonResponse {
        $limits->refresh($request->getClientIp() ?? 'unknown');
        $pair = $this->tokens->refresh($data->refresh_token);

        return $pair === null ? new JsonResponse(['error' => 'invalid_refresh'], 401) : new JsonResponse($pair);
    }

    #[Route('/logout', methods: ['POST'])]
    public function logout(#[CurrentUser] User $user, Request $request): Response
    {
        $this->tokens->logout($user, $request->attributes->getString(MobileAccessHandler::DEVICE));

        return new Response(status: 204);
    }
}
