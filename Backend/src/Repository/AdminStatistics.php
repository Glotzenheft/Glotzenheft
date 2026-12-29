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
use Symfony\Component\HttpKernel\Exception\BadRequestHttpException;

final readonly class AdminStatistics
{
    private const ADMIN = "JSON_CONTAINS(u.roles, '\"ROLE_ADMIN\"')";
    private const FACTORS = ' LEFT JOIN account_mfa f ON f.user_id=u.id LEFT JOIN account_email e ON e.user_id=u.id ';
    private const KEYS = 'SELECT COUNT(*) FROM account_passkey p WHERE p.user_id=u.id';

    public function __construct(private Connection $db) {}

    /**
     * @param array<string,mixed> $params
     * @return array<string,mixed>
     */
    public function users(array $params, int $page, ?int $id = null): array
    {
        $sort = [
            'new' => 'u.created_at DESC', 'name' => 'u.username ASC', 'old' => 'u.created_at ASC',
            'plan' => 'p.name ASC', 'login' => 'u.last_login DESC', 'id' => 'u.id ASC',
        ][$params['sort'] ?? 'new'] ?? null;
        $criteria = ['1=1'];
        $values = [];
        if (!$sort || !is_string($params['q'] ?? '') || mb_strlen($params['q'] ?? '') > 180) {
            throw new BadRequestHttpException();
        }
        $q = trim($params['q'] ?? '');
        if ($id !== null) {
            $criteria[] = 'u.id=?';
            $values[] = $id;
        } elseif ($q !== '') {
            $criteria[] = '(LOCATE(?,u.username)>0 OR u.id=?)';
            array_push($values, $q, (int) ltrim($q, '#'));
        }
        if ($params['status'] ?? '') {
            $criteria[] = 'u.account_status=?';
            $values[] = $params['status'];
        }
        foreach ([
            'role' => ['admin' => self::ADMIN, 'user' => 'NOT '.self::ADMIN],
            'security' => ['mfa' => 'f.user_id IS NOT NULL', 'none' => 'f.user_id IS NULL',
                'verified' => 'e.verified_at IS NOT NULL', 'passkey' => '('.self::KEYS.')>0'],
        ] as $key => $options) {
            if ($params[$key] ?? '') {
                $criteria[] = $options[$params[$key]] ?? throw new BadRequestHttpException();
            }
        }
        if ($params['plan'] ?? null) {
            $criteria[] = 'p.id=?';
            $values[] = $params['plan'];
        }
        $from = ' FROM user u '.self::FACTORS.FeatureRepository::JOIN.' WHERE '.implode(' AND ', $criteria);
        $total = (int) $this->db->fetchOne('SELECT COUNT(*)'.$from, $values);
        $offset = ($page - 1) * 25;
        $items = $this->db->fetchAllAssociative('SELECT u.id, u.username, p.name AS plan, u.account_status AS status,
            u.created_at AS createdAt, u.last_login AS lastLogin, u.suspended_until AS suspendedUntil,
            '.self::ADMIN.' AS admin, f.user_id IS NOT NULL AS mfa, e.verified_at IS NOT NULL AS verified,
            ('.self::KEYS.') AS passkeys'.$from." ORDER BY $sort, u.id DESC LIMIT 25 OFFSET $offset", $values);
        foreach ($items as &$item) {
            foreach (['createdAt', 'lastLogin'] as $date) {
                if (str_starts_with((string) $item[$date], '0000-00-00')) {
                    $item[$date] = null;
                }
            }
            foreach (['admin', 'verified', 'mfa'] as $key) {
                $item[$key] = (bool) $item[$key];
            }
            $item['passkeys'] = (int) $item['passkeys'];
        }
        return ['items' => $items, 'total' => $total];
    }

    /** @return array<string,mixed> */
    public function dashboard(): array
    {
        $today = new \DateTimeImmutable('today', new \DateTimeZone('Europe/Berlin'));
        $start = $today->modify('-29 days');
        $counts = $this->db->fetchAssociative("SELECT COUNT(*) AS total, SUM(u.account_status='active') AS active,
            SUM(u.account_status='suspended') AS suspended, SUM(u.account_status='deactivated') AS deactivated,
            SUM(".self::ADMIN.") AS admins, COUNT(f.user_id) AS mfa, COUNT(e.verified_at) AS verified,
            SUM((".self::KEYS.")>0) AS passkeys FROM user u ".self::FACTORS);
        foreach (['browser', 'mobile'] as $key) {
            $counts[$key] = $this->db->fetchOne("SELECT COUNT(*) FROM {$key}_device d JOIN user u ON u.id=d.user_id
                WHERE d.expires_at>? AND d.version=u.session_version AND u.account_status='active'", [time()]);
        }
        $counts['tracklists'] = $this->db->fetchOne('SELECT COUNT(*) FROM tracklist');
        $counts['movies'] = $this->db->fetchOne("SELECT COUNT(*) FROM media WHERE type='movie'");
        $counts['shows'] = $this->db->fetchOne("SELECT COUNT(*) FROM media WHERE type='tv'");
        $since = time() - 86400;
        $counts['failed'] = $this->db->fetchOne("SELECT COUNT(*) FROM security_event WHERE type='login_failed' AND occurred_at>=?", [$since]);
        $failures = $this->db->fetchAllAssociative("SELECT e.id, e.user_id AS userId, u.username, e.occurred_at AS occurredAt,
            e.failure, e.channel FROM security_event e JOIN user u ON u.id=e.user_id
            WHERE e.type='login_failed' AND e.occurred_at>=? ORDER BY e.occurred_at DESC, e.id DESC LIMIT 100", [$since]);
        $dates = $this->db->fetchAllKeyValue('SELECT DATE(created_at), COUNT(*) FROM user WHERE created_at>=? GROUP BY DATE(created_at)', [$start->format('Y-m-d')]);
        $series = [];
        for ($day = $start; $day <= $today; $day = $day->modify('+1 day')) {
            $series[$day->format('Y-m-d')] = (int) ($dates[$day->format('Y-m-d')] ?? 0);
        }
        $counts['week'] = array_sum(array_slice($series, -7));
        $counts['month'] = array_sum($series);
        return ['counts' => array_map('intval', $counts), 'series' => $series, 'failures' => $failures];
    }
}
