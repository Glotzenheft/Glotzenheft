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

namespace App\Controller\API\User;

use App\Entity\User;
use App\Model\Request\User\ChangePasswordRequestDto;
use App\Model\Request\User\ConfirmAccountActionDto;
use App\Model\Request\User\DeleteAccountRequestDto;
use App\Model\Request\User\SfwSettingsRequestDto;
use App\Security\AccountActionVoter;
use App\Security\BrowserSession;
use App\Service\User\UserService;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;
use Symfony\Component\Security\Http\Attribute\IsGranted;

class UserController extends AbstractController
{
    public function __construct(
        private readonly UserService $userService
    ){}

    #[Route('/mobile/api/user/settings/sfw', name: 'mobile_sfw_get', methods: ['GET'], stateless: true)]
    #[Route('/api/user/settings/sfw', methods: ['GET'])]
    public function sfwSettings(#[CurrentUser] User $user): JsonResponse
    {
        return $this->json(['sfwMode' => $user->isSfwMode()], headers: ['Cache-Control' => 'private, no-store']);
    }

    #[Route('/mobile/api/user/settings/sfw', name: 'mobile_sfw_put', methods: ['PUT'], stateless: true)]
    #[Route('/api/user/settings/sfw', methods: ['PUT'])]
    public function updateSfwSettings(
        #[CurrentUser] User $user,
        #[MapRequestPayload(acceptFormat: 'json')] SfwSettingsRequestDto $settings,
    ): JsonResponse {
        $this->userService->updateSfwMode($user, $settings->sfwMode);
        return $this->sfwSettings($user);
    }

    #[Route('/api/auth/confirm', name: 'confirm_account_action', methods: ['POST'], format: 'json')]
    public function confirmAction(
        #[CurrentUser] User $user,
        Request $request,
        #[MapRequestPayload(acceptFormat: 'json')] ConfirmAccountActionDto $data,
    ): JsonResponse {
        if (!$this->userService->confirmAction($user, $data->action, $data->current_password, $request->getSession())) {
            return $this->json(['error' => 'Invalid current password'], 403);
        }

        return $this->json(null, 204);
    }

    #[IsGranted('IS_AUTHENTICATED_VERY_RECENTLY')]
    #[IsGranted(AccountActionVoter::DELETE_ACCOUNT)]
    #[Route('/api/user', name: 'user_delete', methods: ['DELETE'], format: 'json')]
    public function deleteUser(
        #[CurrentUser] User $user,
        Request $request,
        BrowserSession $session,
        #[MapRequestPayload(acceptFormat: 'json')] DeleteAccountRequestDto $data,
    ): JsonResponse {
        $this->userService->deleteUser($user);
        $session->end($request);
        return $this->json('User deleted successfully');
    }

    #[IsGranted('IS_AUTHENTICATED_VERY_RECENTLY')]
    #[IsGranted(AccountActionVoter::CHANGE_PASSWORD)]
    #[Route('/api/user', name: 'user_change_password', methods: ['POST'], format: 'json')]
    public function changePassword(
        #[CurrentUser] User $user,
        Request $request,
        BrowserSession $session,
        #[MapRequestPayload(acceptFormat: 'json')] ChangePasswordRequestDto $data,
    ): JsonResponse {
        $this->userService->changePassword($user, $data->new_password);
        $session->end($request);
        return $this->json('Password successfully changed');
    }
}
