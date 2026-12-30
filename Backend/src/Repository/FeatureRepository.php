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

namespace App\Repository;

use Doctrine\DBAL\Connection;

final readonly class FeatureRepository
{
    // One effective plan per user, including accounts without an explicit assignment.
    public const JOIN = ' LEFT JOIN account_access a ON a.user_id=u.id
        JOIN access_plan p ON (CASE WHEN a.plan_id IS NOT NULL AND (a.expires_at IS NULL OR a.expires_at>UNIX_TIMESTAMP())
            THEN p.id=a.plan_id ELSE p.fallback=1 END) ';

    public function __construct(private Connection $db) {}

    /** @return array<string,mixed> */
    public function account(int $id): array
    {
        $row = $this->db->fetchAssociative('SELECT p.id,p.name,p.archived,p.settings,a.settings account,
            a.plan_id,a.starts_at,a.expires_at FROM user u'.self::JOIN.'WHERE u.id=?', [$id]);
        if (!$row) {
            throw new \Symfony\Component\HttpKernel\Exception\NotFoundHttpException();
        }
        $explicit = $row['plan_id'] !== null && $row['id'] === $row['plan_id']
            && ($row['expires_at'] === null || $row['expires_at'] > time());
        return [
            'plan' => ['id' => $row['id'], 'name' => $row['name'], 'archived' => (bool) $row['archived']]
                + json_decode($row['settings'], true, flags: JSON_THROW_ON_ERROR)
                + ['icon' => 'star', 'description' => ''],
            'planId' => $explicit ? $row['id'] : null,
            'startsAt' => $explicit ? $row['starts_at'] : null,
            'expiresAt' => $explicit ? $row['expires_at'] : null,
        ] + json_decode($row['account'] ?? '{}', true, flags: JSON_THROW_ON_ERROR)
            + ['groups' => [], 'exceptions' => []];
    }

    /** @return array{plan:array<string,mixed>,groups:array{},exceptions:array{}} */
    public function guest(): array
    {
        $raw = $this->db->fetchOne('SELECT settings FROM access_plan WHERE fallback=1');
        return ['plan' => json_decode($raw ?: '{"features":[]}', true, flags: JSON_THROW_ON_ERROR),
            'groups' => [], 'exceptions' => []];
    }

    /** @return array<string,array<string,mixed>> */
    public function rules(): array
    {
        return array_map(static fn (string $json) => json_decode($json, true, flags: JSON_THROW_ON_ERROR),
            $this->db->fetchAllKeyValue('SELECT feature_key,settings FROM feature_rule'));
    }

    /** @return array<string,list<string>> */
    public function planNamesByFeature(): array
    {
        $names = [];
        foreach ($this->db->iterateAssociative('SELECT name, archived, settings FROM access_plan ORDER BY id') as $row) {
            $settings = json_decode($row['settings'], true, flags: JSON_THROW_ON_ERROR);
            foreach ($settings['features'] as $key) {
                $names[$key][] = $row['name'].($row['archived'] ? ' (archiviert)' : '');
            }
        }
        return $names;
    }

    /** @return list<array<string,mixed>> */
    public function plans(): array
    {
        $counts = $this->db->fetchAllKeyValue('SELECT p.id,COUNT(*) FROM user u'.self::JOIN.'GROUP BY p.id');
        $plans = [];
        foreach ($this->db->fetchAllAssociative('SELECT * FROM access_plan ORDER BY id') as $row) {
            $plans[] = ['id' => $row['id'], 'name' => $row['name'], 'fallback' => (bool) $row['fallback'],
                'archived' => (bool) $row['archived'], 'count' => $counts[$row['id']] ?? 0]
                + json_decode($row['settings'], true, flags: JSON_THROW_ON_ERROR)
                + ['icon' => 'star', 'description' => ''];
        }
        return $plans;
    }

    /** @return list<array<string,mixed>> */
    public function groups(): array
    {
        return $this->db->fetchAllAssociative('SELECT id,name,badge FROM feature_group ORDER BY name');
    }

    public function fallbackCount(): int
    {
        return (int) $this->db->fetchOne('SELECT COUNT(*) FROM user u'.self::JOIN.
            'WHERE a.plan_id IS NULL OR a.expires_at <= UNIX_TIMESTAMP()');
    }

    public function revision(): int
    {
        return (int) $this->db->fetchOne("SELECT MAX(id) FROM admin_audit WHERE action LIKE 'access.%' AND action NOT LIKE '%failed'");
    }

    /** @param array<string,mixed> $values */
    private function save(string $table, ?int $id, array $values): int
    {
        if ($id === null) {
            $this->db->insert($table, $values);
            return (int) $this->db->lastInsertId();
        }
        $this->db->update($table, $values, ['id' => $id]);
        return $id;
    }

    public function saveGroup(?int $id, string $name, string $badge): int
    {
        return $this->save('feature_group', $id, compact('name', 'badge'));
    }

    /** @param array<string,mixed> $plan */
    public function savePlan(?int $id, array $plan): int
    {
        if ($plan['fallback']) {
            $this->db->executeStatement('UPDATE access_plan SET fallback=NULL WHERE fallback=1');
        }
        return $this->save('access_plan', $id, ['name' => $plan['name'], 'archived' => (int) $plan['archived'],
            'fallback' => $plan['fallback'] ? 1 : null, 'settings' => json_encode(
                array_intersect_key($plan, array_flip(['description','badge','icon','features'])), JSON_THROW_ON_ERROR)]);
    }

    /** @param array<string,mixed> $rule */
    public function saveRule(string $key, array $rule): void
    {
        $this->db->executeStatement('INSERT INTO feature_rule (feature_key,settings) VALUES (?,?)
            ON DUPLICATE KEY UPDATE settings=VALUES(settings)', [$key, json_encode($rule, JSON_THROW_ON_ERROR)]);
    }

    /** @param array<string,mixed> $account */
    public function saveAccount(int $id, array $account): void
    {
        $this->db->executeStatement('INSERT INTO account_access (user_id,plan_id,starts_at,expires_at,settings)
            VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE plan_id=VALUES(plan_id), starts_at=VALUES(starts_at),
            expires_at=VALUES(expires_at), settings=VALUES(settings)', [
            $id, $account['planId'], $account['startsAt'], $account['expiresAt'],
            json_encode(['groups' => $account['groups'], 'exceptions' => $account['exceptions']], JSON_THROW_ON_ERROR),
        ]);
    }
}
