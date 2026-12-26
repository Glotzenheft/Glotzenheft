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

use App\Entity\User;
use Doctrine\DBAL\Connection;

final readonly class AdminRepository
{
    public function __construct(private Connection $db, private SecurityEventRepository $events) {}

    /** @return array{registration:string,maintenance:bool,notice:string,minutes:int,invited:string,revision:int,idle:int,rememberDays:int} */
    public function policy(bool $lock = false): array
    {
        $raw = $this->db->fetchOne('SELECT preferences FROM site_policy WHERE id = 1'.($lock ? ' FOR UPDATE' : ''));
        return json_decode($raw ?: '{}', true, flags: JSON_THROW_ON_ERROR) + [
            'registration' => 'open', 'maintenance' => false, 'notice' => '', 'minutes' => 15, 'invited' => '', 'revision' => 0,
            'idle' => 60, 'rememberDays' => 30,
        ];
    }

    /** @param array<string,mixed> $settings */
    public function save(array $settings): void
    {
        $this->db->update('site_policy', ['preferences' => json_encode($settings, JSON_THROW_ON_ERROR)], ['id' => 1]);
    }

    /** @param array<string,mixed> $changes */
    public function record(?User $actor, ?int $target, string $action, string $reason = '', array $changes = []): void
    {
        $this->db->insert('admin_audit', [
            'actor' => $actor?->getId(), 'target' => $target, 'action' => $action, 'reason' => trim($reason),
            'occurred_at' => time(), 'changes' => json_encode($changes, JSON_THROW_ON_ERROR),
        ]);
    }

    public function expireSuspensions(): void
    {
        $this->db->transactional(function () {
            $ids = $this->db->fetchFirstColumn("SELECT id FROM user WHERE suspended_until <= ? AND account_status = 'suspended' FOR UPDATE", [time()]);
            foreach ($ids as $id) {
                $this->db->executeStatement("UPDATE user SET account_status = 'active', suspended_until = NULL, suspension_message = NULL,
                    session_version = session_version + 1 WHERE id = ?", [$id]);
                $this->record(null, (int) $id, 'expired', 'Sperrfrist beendet');
                $this->events->record((int) $id, \App\Enum\SecurityEventType::STATUS_CHANGED);
            }
        });
    }

    /** @return array<string,mixed> */
    public function audit(int $page = 1, ?int $target = null, int $size = 25): array
    {
        $where = $target === null ? '' : ' WHERE a.target = ?';
        $args = $target === null ? [] : [$target];
        $total = (int) $this->db->fetchOne('SELECT COUNT(*) FROM admin_audit a'.$where, $args);
        $offset = ($page - 1) * $size;
        $rows = $this->db->fetchAllAssociative("SELECT a.id, a.actor, a.target, a.action, a.reason, a.occurred_at AS occurredAt,
            a.changes, u.username AS actorName, t.username AS targetName FROM admin_audit a
            LEFT JOIN user u ON u.id = a.actor LEFT JOIN user t ON t.id = a.target
            $where ORDER BY a.id DESC LIMIT $size OFFSET $offset", $args);
        foreach ($rows as &$row) {
            $row['changes'] = json_decode($row['changes'], true, flags: JSON_THROW_ON_ERROR);
        }
        return ['items' => $rows, 'total' => $total];
    }

    public function adminCount(): int
    {
        return (int) $this->db->fetchOne("SELECT COUNT(*) FROM user WHERE JSON_CONTAINS(roles, '\"ROLE_ADMIN\"')");
    }
}
