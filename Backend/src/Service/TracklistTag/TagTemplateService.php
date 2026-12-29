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

namespace App\Service\TracklistTag;

use App\Entity\TracklistTag;
use App\Entity\TracklistTagTemplate;
use App\Entity\User;
use App\Model\Request\TracklistTag\TagTemplateRequest;
use App\Model\Response\TracklistTag\TagTemplateResponse;
use App\Repository\TracklistTagRepository;
use App\Repository\TracklistTagTemplateRepository;
use Doctrine\DBAL\Exception\UniqueConstraintViolationException;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\HttpKernel\Exception\UnprocessableEntityHttpException;

final readonly class TagTemplateService
{
    public function __construct(
        private TracklistTagTemplateRepository $templates,
        private TracklistTagRepository $tags,
        private TracklistTagCounterService $counters,
        private EntityManagerInterface $em,
    ) {}

    /** @return list<TagTemplateResponse> */
    public function overview(User $user): array
    {
        $counts = $this->counters->visibleCounts($user);
        return array_map(static fn(TracklistTagTemplate $template) =>
            TagTemplateResponse::fromEntity($template, $counts), $this->templates->forUser($user));
    }

    public function detail(User $user, int $id): TagTemplateResponse
    {
        return TagTemplateResponse::fromEntity($this->owned($user, $id), $this->counters->visibleCounts($user));
    }

    public function unlink(User $user, int $id, int $tagId): TagTemplateResponse
    {
        $template = $this->owned($user, $id);
        $visible = $template->visibleTags();
        $remaining = array_filter($visible, static fn(TracklistTag $tag) => $tag->getId() !== $tagId);
        if (count($visible) === count($remaining)) {
            throw new NotFoundHttpException('Tag in dieser Vorlage nicht gefunden.');
        }
        $template->replaceVisibleTags(array_values($remaining));
        $this->em->flush();
        return TagTemplateResponse::fromEntity($template, $this->counters->visibleCounts($user));
    }

    private function owned(User $user, int $id): TracklistTagTemplate
    {
        return $this->templates->findOneBy(['user' => $user, 'id' => $id])
            ?? throw new NotFoundHttpException('Vorlage nicht gefunden.');
    }

    public function save(User $user, TagTemplateRequest $request, ?int $id = null): void
    {
        $template = $id === null ? new TracklistTagTemplate($user) : $this->owned($user, $id);
        $selection = $request->tagIds === [] ? [] : $this->tags->visibleSelection($user, $request->tagIds);
        if (count($selection) !== count($request->tagIds)) {
            throw new UnprocessableEntityHttpException('Die Auswahl enthält nicht verfügbare Tags.');
        }
        $template->name = trim($request->name);
        $template->description = $request->description !== null && trim($request->description) !== ''
            ? trim($request->description) : null;
        $template->color = $request->color ?: null;
        $template->replaceVisibleTags($selection);
        $this->em->persist($template);
        try {
            $this->em->flush();
        } catch (UniqueConstraintViolationException $e) {
            throw new ConflictHttpException('Dieser Vorlagenname ist bereits vergeben.', $e);
        }
    }

    public function delete(User $user, int $id): void
    {
        $this->em->remove($this->owned($user, $id));
        $this->em->flush();
    }
}
