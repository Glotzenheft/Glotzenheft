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

namespace App\Controller\API\TracklistTag;

use App\Entity\User;
use App\Enum\Feature\TagFeature;
use App\Model\Request\TracklistTag\TagTemplateRequest;
use App\Service\TracklistTag\TagTemplateService;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;
use Symfony\Component\Security\Http\Attribute\IsGranted;

#[Route('/api/tags/templates', name: 'tag_templates_', format: 'json')]
final class TagTemplateController extends AbstractController
{
    public function __construct(private readonly TagTemplateService $templates) {}

    #[Route('', name: 'list', methods: ['GET'])]
    #[IsGranted(TagFeature::TEMPLATES->value)]
    public function overview(#[CurrentUser] User $user): JsonResponse
    {
        return $this->json($this->templates->overview($user));
    }

    #[Route('/{id}', name: 'detail', requirements: ['id' => '[1-9]\d*'], methods: ['GET'])]
    #[IsGranted(TagFeature::TEMPLATES->value)]
    public function detail(#[CurrentUser] User $user, int $id): JsonResponse
    {
        return $this->json($this->templates->detail($user, $id));
    }

    #[Route('/{id}/tags/{tagId}', name: 'unlink', requirements: ['id' => '[1-9]\d*', 'tagId' => '[1-9]\d*'], methods: ['DELETE'])]
    #[IsGranted(TagFeature::MANAGE_TEMPLATES->value)]
    public function unlink(#[CurrentUser] User $user, int $id, int $tagId): JsonResponse
    {
        return $this->json($this->templates->unlink($user, $id, $tagId));
    }

    #[Route('', name: 'create', methods: ['POST'])]
    #[Route('/{id}', name: 'update', requirements: ['id' => '[1-9]\d*'], methods: ['PUT'])]
    #[IsGranted(TagFeature::MANAGE_TEMPLATES->value)]
    public function save(#[CurrentUser] User $user, #[MapRequestPayload] TagTemplateRequest $request, ?int $id = null): Response
    {
        $this->templates->save($user, $request, $id);
        return new Response(status: Response::HTTP_NO_CONTENT);
    }

    #[Route('/{id}', name: 'delete', requirements: ['id' => '[1-9]\d*'], methods: ['DELETE'])]
    #[IsGranted(TagFeature::MANAGE_TEMPLATES->value)]
    public function delete(#[CurrentUser] User $user, int $id): Response
    {
        $this->templates->delete($user, $id);
        return new Response(status: Response::HTTP_NO_CONTENT);
    }
}
