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

final readonly class PasskeyRepository
{
    public function __construct(private Connection $db) {}

    /** @return list<array{id:string,label:string,credential:string}> */
    public function all(int $user): array
    {
        return $this->db->fetchAllAssociative('SELECT id, label, credential FROM account_passkey WHERE user_id = ? ORDER BY label, id', [$user]);
    }

    public function owner(string $id): int
    {
        return (int) $this->db->fetchOne('SELECT user_id FROM account_passkey WHERE id = ?', [$id]);
    }

    public function locked(int $user, string $id): ?string
    {
        return $this->db->fetchOne('SELECT credential FROM account_passkey WHERE id = ? AND user_id = ? FOR UPDATE', [$id, $user]) ?: null;
    }

    public function add(int $user, string $id, string $label, string $credential): void
    {
        $this->db->insert('account_passkey', compact('id', 'label', 'credential') + ['user_id' => $user]);
    }

    public function update(string $id, string $credential): void
    {
        $this->db->update('account_passkey', compact('credential'), compact('id'));
    }

    public function remove(int $user, string $id): void
    {
        $this->db->delete('account_passkey', ['user_id' => $user, 'id' => $id]);
    }
}
