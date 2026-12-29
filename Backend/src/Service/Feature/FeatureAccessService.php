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

use App\Enum\FeatureState;
use App\Repository\FeatureRepository;
use Symfony\Component\HttpFoundation\RequestStack;

final readonly class FeatureAccessService implements FeaturePermissions
{
    public function __construct(
        private FeatureCatalog $catalog,
        private FeatureRepository $repo,
        private RequestStack $requests,
    ) {}

    /**
     * @param array<string,mixed> $account
     * @param array<string,mixed> $rule
     */
    public static function reason(string $key, array $account, array $rule, int $now): ?string
    {
        $exception = $account['exceptions'][$key] ?? [];
        $kind = ($exception['until'] ?? PHP_INT_MAX) > $now ? ($exception['kind'] ?? '') : '';
        if ($kind !== 'regular' && ($exception['round'] ?? 0) !== ($rule['round'] ?? 0)) {
            $kind = '';
        }
        $included = in_array($key, $account['plan']['features'], true);
        $group = array_intersect($account['groups'], $rule['groups'] ?? []);
        return match (FeatureState::tryFrom($rule['state'] ?? '')) {
            FeatureState::INTERNAL => $kind === 'internal' ? 'Intern' : null,
            FeatureState::BETA => !$included && ($rule['requiresPlan'] ?? true) ? null :
                ($kind === 'beta' ? 'Betatest' : ($group ? 'Testgruppe' : null)),
            FeatureState::RELEASED => $included ? 'Tarif' : ($kind === 'regular' ? 'Einzelfreigabe' : null),
            default => null,
        };
    }

    /**
     * @param array<string,mixed> $account
     * @param array<string,array<string,mixed>> $rules
     */
    private function decision(string $key, array $account, array $rules, int $now): ?string
    {
        $definition = $this->catalog->find($key);
        if (!$definition) {
            return null;
        }
        foreach ($definition->requires as $dependency) {
            if (!$this->decision($dependency->value, $account, $rules, $now)) {
                return null;
            }
        }
        return self::reason($key, $account, $rules[$key] ?? [], $now);
    }

    public function allowsPublicSearch(string $key): bool
    {
        return $this->catalog->find($key)?->publicSearch
            && $this->decision($key, $this->repo->guest(), $this->repo->rules(), time()) !== null;
    }

    public function allows(int $id, string $key): bool
    {
        if (!$this->catalog->find($key)) {
            return false;
        }
        // Reuse decisions only for this account and request, including nested tag and media responses.
        $request = $this->requests->getCurrentRequest();
        if (!$request) {
            return $this->decision($key, $this->repo->account($id), $this->repo->rules(), time()) !== null;
        }
        $cacheKey = '_feature_access_'.$id;
        if (!$request->attributes->has($cacheKey)) {
            $account = $this->repo->account($id);
            $rules = $this->repo->rules();
            $now = time();
            $granted = [];
            foreach ($this->catalog->all() as $candidate => $definition) {
                if ($this->decision($candidate, $account, $rules, $now) !== null) {
                    $granted[$candidate] = true;
                }
            }
            $request->attributes->set($cacheKey, $granted);
        }
        return isset($request->attributes->get($cacheKey)[$key]);
    }

    /** @return array<string,mixed> */
    public function profile(int $id, bool $admin = false): array
    {
        $account = $this->repo->account($id);
        $rules = $this->repo->rules();
        $features = [];
        $now = time();
        $next = $account['expiresAt'];
        foreach ($this->catalog->all() as $key => $definition) {
            $rule = $rules[$key] ?? [];
            $reason = $this->decision($key, $account, $rules, $now);
            $until = $account['exceptions'][$key]['until'] ?? null;
            if ($until > $now && ($next === null || $until < $next)) {
                $next = $until;
            }
            $released = ($rule['state'] ?? '') === 'released';
            $mode = $reason ? 'granted' : ($released ? ($rule['mode'] ?? 'locked') : 'hidden');
            if ($admin || $mode !== 'hidden') {
                $features[$key] = ['name' => $definition->name, 'description' => $definition->description, 'mode' => $mode]
                    + ($admin ? ['reason' => $reason] : []);
            }
        }
        if (!$admin) {
            $account['testGroups'] = [];
            if ($account['groups']) {
                foreach ($this->repo->groups() as $group) {
                    if (in_array($group['id'], $account['groups'], true)) {
                        $account['testGroups'][] = ['name' => $group['name'], 'badge' => $group['badge']];
                    }
                }
            }
            unset($account['groups'], $account['exceptions'], $account['plan']['features'], $account['plan']['archived']);
        }
        return $account + ['features' => (object) $features, 'refreshAt' => $next];
    }
}
