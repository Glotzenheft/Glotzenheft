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
use App\Service\Authorization\DeviceSessions;
use App\Security\BrowserSession;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

#[Route('/api/auth/sessions')]
final readonly class DeviceController
{
    public function __construct(private DeviceSessions $devices, private BrowserSession $session) {}

    #[Route('', methods: ['GET'])]
    public function list(#[CurrentUser] User $user, Request $request): JsonResponse
    {
        return new JsonResponse($this->devices->listFor($user, $request));
    }

    #[Route('', methods: ['DELETE'])]
    #[Route('/{id}', methods: ['DELETE'])]
    public function revoke(#[CurrentUser] User $user, Request $request, ?string $id = null): Response
    {
        if ($id !== null && !preg_match('/^(?:m_)?[a-f0-9]{32}$/D', $id)) {
            return new JsonResponse(['error' => 'Session not found'], 404);
        }
        if (!$this->devices->revoke($user, $id)) {
            return new JsonResponse(['error' => 'Session not found'], 404);
        }
        if ($id === null || $id === $request->getSession()->get('device_id')) {
            $this->session->end($request);
        }

        return new Response(status: 204);
    }
}
