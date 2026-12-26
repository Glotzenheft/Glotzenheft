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
use App\Enum\SecurityEventType;
use App\Repository\SecurityEventRepository;
use App\Security\BrowserSession;
use App\Model\Request\User\RegisterRequestDto;
use App\Service\Authorization\AuthorizationService;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

class AuthorizationController extends AbstractController
{
    public function __construct(
        private readonly AuthorizationService $authorizationService,
        private readonly SecurityEventRepository $events,
    ){}

    #[Route('/api/register', name: 'register', methods: ['POST'], format: 'json')]
    public function registerUser(
        Request $request,
        #[MapRequestPayload(acceptFormat: 'json')] RegisterRequestDto $data,
    ): JsonResponse {
        if (!$this->authorizationService->registerUser($data, $request->getClientIp() ?? 'unknown')) {
            return $this->json(['error' => 'User already exists'], 409);
        }

        return $this->json(['message' => 'User registered successfully'], 201);
    }

    #[Route('/api/login', name: 'login', methods: ['POST'], format: 'json')]
    public function login(#[CurrentUser] User $user): JsonResponse
    {
        return $this->json(['message' => 'Login successful', 'id' => $user->getId(), 'username' => $user->getUserIdentifier()]);
    }

    #[Route('/api/auth/security-events', methods: ['GET'])]
    public function history(#[CurrentUser] User $user): JsonResponse
    {
        return $this->json($this->events->recent($user));
    }

    #[Route('/api/logout', name: 'logout', methods: ['POST'])]
    public function logout(#[CurrentUser] User $user, Request $request, BrowserSession $session): JsonResponse
    {
        $session->end($request);
        $this->events->record((int) $user->getId(), SecurityEventType::BROWSER_LOGOUT);
        return $this->json(null, 204);
    }

    #[Route('/mobile/api/auth/me', name: 'mobile_current_account', methods: ['GET'], stateless: true)]
    #[Route('/api/auth/me', name: 'current_account', methods: ['GET'])]
    public function currentAccount(#[CurrentUser] User $user): JsonResponse
    {
        return $this->json([
            'id' => $user->getId(),
            'username' => $user->getUserIdentifier(),
            'roles' => $user->getRoles(),
            'status' => $user->getAccountStatus()->value,
        ], headers: ['Cache-Control' => 'private, no-store']);
    }

    #[Route('/api/auth/check', name: 'check_session', methods: ['GET'])]
    public function checkAuthenticationEndpoint(): JsonResponse
    {
        return $this->json(['status' => 'Authenticated'], headers: ['Cache-Control' => 'no-store']);
    }
}
