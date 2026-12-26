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
use App\Model\Request\User\PasskeyManagementDto;
use App\Model\Request\User\PasskeyProofDto;
use App\Service\Authorization\Passkeys;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

#[Route('/api', format: 'json')]
final readonly class PasskeyController
{
    public function __construct(private Passkeys $keys) {}

    #[Route('/login/passkey/options', name: 'passkey_options', methods: ['POST'])]
    public function options(Request $request): JsonResponse
    {
        return new JsonResponse($this->keys->options($request));
    }

    #[Route('/auth/passkeys', methods: ['GET'])]
    public function index(#[CurrentUser] User $user): JsonResponse
    {
        return new JsonResponse($this->keys->list($user));
    }

    #[Route('/auth/passkeys/manage', methods: ['POST'])]
    public function manage(
        #[CurrentUser] User $user,
        Request $request,
        #[MapRequestPayload(acceptFormat: 'json')] PasskeyManagementDto $data,
    ): JsonResponse {
        $result = $this->keys->manage($user, $request, $data);
        return new JsonResponse($result, $result['status']);
    }

    #[Route('/auth/passkeys/confirm', methods: ['POST'])]
    public function confirm(
        #[CurrentUser] User $user,
        Request $request,
        #[MapRequestPayload(acceptFormat: 'json')] PasskeyProofDto $data,
    ): JsonResponse {
        return new JsonResponse([], $this->keys->confirm($user, $request, $data));
    }
}
