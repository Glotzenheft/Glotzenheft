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

namespace App\Service\Feature;

use App\Entity\User;
use App\Model\Request\Admin\AccessChangeDto;
use App\Repository\AdminRepository;
use App\Repository\FeatureRepository;
use DateTimeImmutable;
use DateTimeZone;
use Doctrine\DBAL\Exception\UniqueConstraintViolationException;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;
use Symfony\Component\HttpKernel\Exception\UnprocessableEntityHttpException;

final readonly class FeatureAdministration
{
    public function __construct(
        private FeatureCatalog $catalog,
        private FeatureRepository $repo,
        private AdminRepository $audit,
        private FeatureAccessService $access,
    ) {}

    /** @return array<string,mixed> */
    public function overview(?int $target): array
    {
        $revision = $this->repo->revision();
        $rules = $this->repo->rules();
        $features = [];
        foreach ($this->catalog->all() as $key => $definition) {
            $features[] = [
                'key' => $key, 'name' => $definition->name,
                'requires' => array_map(static fn ($feature) => $feature->value, $definition->requires),
                'description' => $definition->description.($definition->requires ? ' Benötigt '.implode(', ',
                    array_map(fn ($feature) => $this->catalog->find($feature->value)->name, $definition->requires)).'.' : '')
                    .($definition->publicSearch ? ' Für Gäste gilt der Standardtarif.' : ''),
                'category' => $definition->category->label(), 'configured' => isset($rules[$key]),
            ] + ($rules[$key] ?? []) + [
                'state' => $definition->defaultState->value, 'groups' => [], 'requiresPlan' => true, 'mode' => 'locked',
            ];
        }
        return ['revision' => $revision, 'features' => $features, 'plans' => $this->repo->plans(),
            'groups' => $this->repo->groups(), 'fallbackCount' => $this->repo->fallbackCount(), 'account' => $target ? $this->access->profile($target, true) : null];
    }

    /** @return array<string,mixed> */
    public function auditPage(int $page = 1, ?int $target = null, int $size = 25): array
    {
        $result = $this->audit->audit($page, $target, $size);
        foreach ($result['items'] as &$item) {
            if ($item['action'] !== 'access.plan') {
                continue;
            }
            $before = $item['changes']['before']['features'] ?? [];
            $after = $item['changes']['after']['features'] ?? [];
            $label = fn (string $key): string => $this->catalog->find($key)->name ?? $key;
            $item['changes']['added'] = array_values(array_map($label, array_diff($after, $before)));
            $item['changes']['removed'] = array_values(array_map($label, array_diff($before, $after)));
        }

        return $result;
    }

    public static function expiry(int $start, string $duration, string $date): ?int
    {
        $zone = new DateTimeZone('Europe/Berlin');
        $from = (new DateTimeImmutable('@'.$start))->setTimezone($zone);
        if ($duration === 'unlimited') {
            return null;
        }
        if ($duration === 'custom') {
            $day = DateTimeImmutable::createFromFormat('!Y-m-d', $date, $zone);
            if (!$day || $day->format('Y-m-d') !== $date || $day->modify('+1 day')->getTimestamp() <= $start) {
                throw new UnprocessableEntityHttpException();
            }
            return $day->modify('+1 day')->getTimestamp();
        }
        $first = $from->modify('first day of this month')->modify($duration === 'year' ? '+1 year' : '+1 month');
        $day = min((int) $from->format('j'), (int) $first->format('t'));
        return $first->setDate((int) $first->format('Y'), (int) $first->format('n'), $day)->getTimestamp();
    }

    public function apply(User $actor, AccessChangeDto $data): void
    {
        if ($data->revision !== $this->repo->revision()) {
            throw new ConflictHttpException();
        }
        if ($data->userAction() !== ($data->target !== null)
            || (in_array($data->action, ['plan','group'], true) && trim($data->name) === '')
            || !array_is_list($data->features) || !array_is_list($data->groups)
            || array_diff($data->features, array_keys($this->catalog->all()))
            || array_diff($data->groups, array_column($this->repo->groups(), 'id'))
            || (in_array($data->action, ['rule','exception'], true) && !$this->catalog->find($data->key))) {
            throw new UnprocessableEntityHttpException();
        }

        try {
            [$before, $after] = match ($data->action) {
                'plan' => $this->plan($data),
                'group' => $this->group($data),
                'rule' => $this->rule($data),
                default => $this->account($data),
            };
        } catch (UniqueConstraintViolationException $e) {
            throw new ConflictHttpException(previous: $e);
        }
        $this->audit->record($actor, $data->target, 'access.'.$data->action, $data->reason, compact('before','after'));
    }

    /** @return array<int,mixed> */
    private function plan(AccessChangeDto $data): array
    {
        $plans = array_column($this->repo->plans(), null, 'id');
        $before = $plans[$data->id ?? 0] ?? null;
        if (($data->id && !$before) || ($before && $before['fallback'] && !$data->fallback)
            || ($data->fallback && $data->archived)) {
            throw new ConflictHttpException();
        }
        $after = ['id' => $data->id, 'name' => trim($data->name), 'description' => trim($data->description),
            'archived' => $data->archived, 'fallback' => $data->fallback, 'badge' => $data->badge,
            'icon' => $data->icon, 'features' => array_values(array_unique($data->features))];
        $after['id'] = $this->repo->savePlan($data->id, $after);
        if ($data->fallback && !($before['fallback'] ?? false)) {
            $before['previousDefault'] = array_search(true, array_column($plans, 'fallback', 'id'), true);
        }
        return [$before ?? [], $after];
    }

    /** @return array<int,mixed> */
    private function group(AccessChangeDto $data): array
    {
        $groups = array_column($this->repo->groups(), null, 'id');
        if ($data->id && !isset($groups[$data->id])) {
            throw new ConflictHttpException();
        }
        $id = $this->repo->saveGroup($data->id, trim($data->name), $data->badge);
        return [$groups[$id] ?? [], ['id' => $id, 'name' => trim($data->name), 'badge' => $data->badge]];
    }

    /** @return array<int,mixed> */
    private function rule(AccessChangeDto $data): array
    {
        $before = $this->repo->rules()[$data->key] ?? [];
        $after = ['state' => $data->state, 'groups' => $data->state === 'beta' ? array_values(array_unique($data->groups)) : [],
            'requiresPlan' => $data->requiresPlan, 'mode' => $data->mode];
        // A later test phase must not reactivate individual invitations from an earlier one.
        $after['round'] = ($before['round'] ?? 0) + (int) (in_array($before['state'] ?? '', ['internal','beta'], true)
            && ($before['state'] !== $data->state));
        $this->repo->saveRule($data->key, $after);
        return [['key' => $data->key] + $before, ['key' => $data->key] + $after];
    }

    /** @return array<int,mixed> */
    private function account(AccessChangeDto $data): array
    {
        $id = (int) $data->target;
        $before = $this->repo->account($id);
        unset($before['plan']);
        $after = $before;
        $now = time();
        if ($data->action === 'membership') {
            $after['groups'] = array_values(array_unique($data->groups));
        } elseif ($data->action === 'exception') {
            unset($after['exceptions'][$data->key]);
            if ($data->kind !== 'none') {
                $rule = $this->repo->rules()[$data->key] ?? [];
                $after['exceptions'][$data->key] = ['kind' => $data->kind, 'round' => $rule['round'] ?? 0,
                    'until' => self::expiry($now, $data->duration, $data->date)];
            }
        } else {
            $plans = array_column($this->repo->plans(), null, 'id');
            if (($data->id && ($plans[$data->id]['archived'] ?? true))
                || ($data->extend && (!$before['expiresAt'] || $before['planId'] !== $data->id))) {
                throw new ConflictHttpException();
            }
            $after['planId'] = $data->id;
            $after['startsAt'] = $data->extend ? $before['startsAt'] : ($data->id ? $now : null);
            $after['expiresAt'] = $data->id ? self::expiry($data->extend ? $before['expiresAt'] : $now,
                $data->duration, $data->date) : null;
        }
        $this->repo->saveAccount($id, $after);
        return [$before, $after];
    }
}
