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
use App\Model\Request\User\MfaManagementDto;
use App\Model\Request\User\MfaProofDto;
use App\Service\Authorization\MfaManagement;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

#[Route('/api/auth/mfa', format: 'json')]
final readonly class MfaController
{
    public function __construct(private MfaManagement $mfa) {}

    #[Route('', methods: ['GET'])]
    public function status(#[CurrentUser] User $user): JsonResponse
    {
        return new JsonResponse($this->mfa->status($user));
    }

    #[Route('/manage', methods: ['POST'])]
    public function manage(
        #[CurrentUser] User $user,
        Request $request,
        #[MapRequestPayload(acceptFormat: 'json')] MfaManagementDto $data,
    ): JsonResponse {
        $result = $this->mfa->manage($user, $data, $request);
        return new JsonResponse($result, $result['status']);
    }

    #[Route('/confirm', methods: ['POST'])]
    public function confirm(
        #[CurrentUser] User $user,
        Request $request,
        #[MapRequestPayload(acceptFormat: 'json')] MfaProofDto $data,
    ): JsonResponse {
        $result = $this->mfa->confirm($user, $data, $request);
        return new JsonResponse($result, $result['status']);
    }
}
