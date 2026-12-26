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
use App\Model\Request\User\CheckPasswordResetDto;
use App\Model\Request\User\ConfirmPasswordResetDto;
use App\Model\Request\User\RequestPasswordResetDto;
use App\Security\BrowserSession;
use App\Service\Authorization\PasswordRecovery;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

#[Route('/api/password-reset', methods: ['POST'], format: 'json')]
final readonly class PasswordResetController
{
    public function __construct(private PasswordRecovery $recovery) {}

    #[Route('/request', name: 'reset_request')]
    public function request(Request $request, #[MapRequestPayload(acceptFormat: 'json')] RequestPasswordResetDto $data): Response
    {
        $this->recovery->request($request, $data->email);
        return new Response(status: 202);
    }

    #[Route('/check', name: 'reset_check')]
    public function check(Request $request, #[MapRequestPayload(acceptFormat: 'json')] CheckPasswordResetDto $data): Response
    {
        return new Response(status: $this->recovery->valid($request, $data->token) ? 204 : 410);
    }

    #[Route('/confirm', name: 'reset_confirm')]
    public function confirm(
        Request $request,
        #[MapRequestPayload(acceptFormat: 'json')] ConfirmPasswordResetDto $data,
        #[CurrentUser] ?User $current,
        BrowserSession $session,
    ): Response {
        $id = $this->recovery->confirm($request, $data->token, $data->new_password);
        if ($id === null) {
            return new Response(status: 410);
        }
        if ($current?->getId() === $id) {
            $session->end($request);
        }
        return new Response(status: 204);
    }
}
