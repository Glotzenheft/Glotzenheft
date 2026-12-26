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
use App\Enum\SecurityEventType;
use Doctrine\DBAL\Connection;

final readonly class SecurityEventRepository
{
    private const LIMIT = 50;

    public function __construct(private Connection $db) {}

    // Use the current DBAL transaction, including during Doctrine lifecycle events.
    public function record(int $userId, SecurityEventType $type, ?string $failure = null, ?string $channel = null): void
    {
        $this->db->insert('security_event', [
            'user_id' => $userId, 'type' => $type->value, 'occurred_at' => time(),
            'failure' => $failure, 'channel' => $channel,
        ]);
        $last = $this->db->fetchOne(
            'SELECT id FROM security_event WHERE user_id = ? ORDER BY id DESC LIMIT 1 OFFSET '.(self::LIMIT - 1),
            [$userId],
        );
        if ($last !== false) {
            $this->db->executeStatement('DELETE FROM security_event WHERE user_id = ? AND id < ?', [$userId, $last]);
        }
    }

    /** @return list<array{type: string, occurredAt: int}> */
    public function recent(User $user): array
    {
        return array_map(static fn (array $row): array => [
            'type' => $row['type'], 'occurredAt' => (int) $row['occurred_at'],
        ], $this->db->fetchAllAssociative(
            'SELECT type, occurred_at FROM security_event WHERE user_id = ? ORDER BY id DESC LIMIT '.self::LIMIT,
            [$user->getId()],
        ));
    }
}
