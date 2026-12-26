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

namespace App\Controller\API\Tracklist;

use App\Entity\User;
use App\Repository\ArchivedEpisodeRepository;
use App\Service\Media\ArchiveVisibility;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

#[Route('/api/archive/episodes', stateless: true)]
final class ArchivedEpisodeController extends AbstractController
{
    #[Route('', methods: ['GET'])]
    public function list(#[CurrentUser] User $user, ArchivedEpisodeRepository $archive, ArchiveVisibility $visibility): JsonResponse
    {
        $entries = $archive->findBy(['user' => $user], ['archivedAt' => 'DESC', 'id' => 'DESC']);
        return $this->json($visibility->visibleEntries($user, $entries));
    }

    #[Route('/{archiveId<\d+>}', methods: ['DELETE'])]
    public function dismiss(int $archiveId, #[CurrentUser] User $user, ArchivedEpisodeRepository $archive): Response
    {
        if (!$archive->dismiss($archiveId, $user)) {
            throw $this->createNotFoundException();
        }
        return new Response(status: Response::HTTP_NO_CONTENT);
    }
}
