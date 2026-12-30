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

namespace App\Controller\API;

use App\Entity\User;
use App\Model\Request\Admin\AccessChangeDto;
use App\Service\Feature\FeatureAdministration;
use App\Model\Request\Admin\AdminActionDto;
use App\Model\Request\Admin\PolicyDto;
use App\Model\Request\Admin\UnlockDto;
use App\Model\Request\Admin\UserSearchDto;
use App\Repository\AdminRepository;
use App\Repository\AdminStatistics;
use App\Repository\SecurityEventRepository;
use App\Repository\UserRepository;
use App\Security\AdminVoter;
use App\Service\Admin\Administration;
use App\Service\Authorization\DeviceSessions;
use App\Service\Authorization\Passkeys;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Attribute\MapQueryString;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;
use Symfony\Component\Security\Http\Attribute\IsGranted;

#[Route('/api', format: 'json')]
final class AdminController extends AbstractController
{
    public function __construct(
        private readonly AdminRepository $repo,
        private readonly Administration $admin,
        private readonly AdminStatistics $stats,
    ) {}

    #[Route('/site', name: 'site_info', methods: ['GET'])]
    public function site(): JsonResponse
    {
        return new JsonResponse(array_intersect_key($this->repo->policy(), array_flip(['maintenance', 'notice', 'registration', 'rememberDays'])));
    }

    #[IsGranted('ADMIN_ACCESS')]
    #[Route('/admin/features', methods: ['GET'])]
    public function features(Request $request, FeatureAdministration $features): JsonResponse
    {
        return new JsonResponse($features->overview($request->query->getInt('target') ?: null),
            headers: ['Cache-Control' => 'private, no-store']);
    }

    #[IsGranted('ADMIN_ACCESS')]
    #[Route('/admin/features/options', methods: ['POST'])]
    public function featureOptions(#[CurrentUser] User $actor, Request $request, Passkeys $keys,
        #[MapRequestPayload(acceptFormat: 'json')] AccessChangeDto $data): JsonResponse
    {
        return new JsonResponse($keys->options($request, $actor, $data->passkeyPurpose()));
    }

    #[IsGranted('ADMIN_ACCESS')]
    #[Route('/admin/features', methods: ['POST'])]
    public function changeFeatures(#[CurrentUser] User $actor, Request $request,
        #[MapRequestPayload(acceptFormat: 'json')] AccessChangeDto $data): JsonResponse
    {
        $this->admin->changeAccess($actor, $request, $data);
        return new JsonResponse(['ok' => true]);
    }

    #[Route('/admin/access', methods: ['GET'])]
    public function access(Request $request): JsonResponse
    {
        return new JsonResponse(['until' => $this->isGranted('ADMIN_ACCESS') ? $request->getSession()->get('admin_grant')['until'] : 0]);
    }

    #[Route('/admin/options', methods: ['POST'])]
    public function options(#[CurrentUser] User $actor, Request $request, Passkeys $keys): JsonResponse
    {
        return new JsonResponse($keys->options($request, $actor));
    }

    #[IsGranted('SYSTEM_MANAGE')]
    #[Route('/admin/system/options', methods: ['POST'])]
    public function systemOptions(#[CurrentUser] User $actor, Request $request, Passkeys $keys,
        #[MapRequestPayload(acceptFormat: 'json')] PolicyDto $data): JsonResponse
    {
        return new JsonResponse($keys->options($request, $actor, $data->passkeyPurpose()));
    }

    #[Route('/admin/unlock', methods: ['POST'])]
    public function unlock(#[CurrentUser] User $actor, Request $request, #[MapRequestPayload(acceptFormat: 'json')] UnlockDto $data): JsonResponse
    {
        return new JsonResponse(['until' => $this->admin->unlock($actor, $request, $data)]);
    }

    #[IsGranted('ADMIN_ACCESS')]
    #[Route('/admin/renew/options', methods: ['POST'])]
    public function renewalOptions(#[CurrentUser] User $actor, Request $request, Passkeys $keys): JsonResponse
    {
        return new JsonResponse($keys->options($request, $actor, Administration::RENEW_PURPOSE));
    }

    #[IsGranted('ADMIN_ACCESS')]
    #[Route('/admin/renew', methods: ['POST'])]
    public function renew(#[CurrentUser] User $actor, Request $request, #[MapRequestPayload(acceptFormat: 'json')] UnlockDto $data): JsonResponse
    {
        return new JsonResponse(['until' => $this->admin->renew($actor, $request, $data)]);
    }

    #[Route('/admin/lock', methods: ['POST'])]
    public function lock(#[CurrentUser] User $actor, Request $request): JsonResponse
    {
        if ($request->getSession()->remove('admin_grant')) {
            $this->repo->record($actor, null, 'lock');
        }
        return new JsonResponse(['until' => 0]);
    }

    #[IsGranted('ADMIN_ACCESS')]
    #[Route('/admin/dashboard', methods: ['GET'])]
    public function dashboard(\App\Repository\FeatureRepository $features, FeatureAdministration $access): JsonResponse
    {
        return new JsonResponse($this->stats->dashboard() + [
            'plans' => $features->plans(), 'recent' => $access->auditPage(size: 5)['items'], 'rights' => AdminVoter::RIGHTS,
        ]);
    }

    #[IsGranted('USER_VIEW')]
    #[Route('/admin/users', methods: ['GET'])]
    public function users(\App\Repository\FeatureRepository $features, #[MapQueryString] UserSearchDto $query = new UserSearchDto()): JsonResponse
    {
        return new JsonResponse($this->stats->users((array) $query, $query->page) + ['plans' => $features->plans()]);
    }

    #[IsGranted('USER_VIEW')]
    #[Route('/admin/users/{id}', methods: ['GET'])]
    public function user(int $id, Request $request, UserRepository $users, DeviceSessions $devices, SecurityEventRepository $events): JsonResponse
    {
        $user = $users->find($id) ?? throw $this->createNotFoundException();
        return new JsonResponse([
            'user' => $this->stats->users([], 1, $id)['items'][0],
            'devices' => $devices->listFor($user, $request), 'events' => $events->recent($user),
            'history' => $this->repo->audit(target: $id)['items'],
        ]);
    }

    #[IsGranted('USER_SUSPEND')]
    #[Route('/admin/users/{id}/actions/options', methods: ['POST'])]
    public function actionOptions(#[CurrentUser] User $actor, int $id, Request $request,
        #[MapRequestPayload(acceptFormat: 'json')] AdminActionDto $data): JsonResponse
    {
        return new JsonResponse($this->admin->actionOptions($actor, $id, $request, $data));
    }

    #[IsGranted('ADMIN_ACCESS')]
    #[Route('/admin/users/{id}/actions', methods: ['POST'])]
    public function apply(#[CurrentUser] User $actor, int $id, Request $request,
        #[MapRequestPayload(acceptFormat: 'json')] AdminActionDto $data): JsonResponse
    {
        $this->admin->apply($actor, $id, $request, $data);
        return new JsonResponse(['ok' => true]);
    }

    #[IsGranted('AUDIT_VIEW')]
    #[Route('/admin/audit', methods: ['GET'])]
    public function audit(Request $request, FeatureAdministration $access): JsonResponse
    {
        return new JsonResponse($access->auditPage(max(1, min(10000000, $request->query->getInt('page', 1))),
            $request->query->getInt('target') ?: null));
    }

    #[IsGranted('SYSTEM_MANAGE')]
    #[Route('/admin/system', methods: ['GET'])]
    public function system(#[Autowire('%kernel.environment%')] string $environment): JsonResponse
    {
        return new JsonResponse(['settings' => $this->repo->policy(), 'environment' => $environment,
            'mail' => match ($environment) {
                'dev' => 'Lokales SMTP · Port 1025', 'test' => 'Testtransport', default => 'Symfony Mailer',
            }]);
    }

    #[IsGranted('SYSTEM_MANAGE')]
    #[Route('/admin/system', methods: ['POST'])]
    public function configure(#[CurrentUser] User $actor, Request $request, #[MapRequestPayload(acceptFormat: 'json')] PolicyDto $data): JsonResponse
    {
        $this->admin->configure($actor, $request, $data);
        return new JsonResponse(['ok' => true]);
    }
}
