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

use App\Enum\AccountStatus;
use Doctrine\DBAL\Connection;

final readonly class AccountMfaRepository
{
    public function __construct(private Connection $db) {}

    /** @return array{ciphertext:string, lastStep:int, recovery:list<string>, requirePasskeyCode:bool}|null */
    public function find(int $id, bool $lock = false): ?array
    {
        $row = $this->db->fetchAssociative('SELECT ciphertext, last_step, recovery, require_passkey_code FROM account_mfa WHERE user_id = ?'
            .($lock ? ' FOR UPDATE' : ''), [$id]);
        if (!$row) {
            return null;
        }
        return [
            'ciphertext' => $row['ciphertext'], 'lastStep' => (int) $row['last_step'],
            'requirePasskeyCode' => (bool) $row['require_passkey_code'],
            'recovery' => json_decode($row['recovery'], true, flags: JSON_THROW_ON_ERROR),
        ];
    }

    public function locked(int $id, int $version, callable $operation): mixed
    {
        return $this->withStatus($id, $version, 'active', $operation);
    }

    public function verifyBlockedPasskey(int $id, int $version, AccountStatus $status, callable $operation): mixed
    {
        return $status->isBlocked() ? $this->withStatus($id, $version, $status->value, $operation) : null;
    }

    private function withStatus(int $id, int $version, string $status, callable $operation): mixed
    {
        return $this->db->transactional(function () use ($id, $version, $operation, $status) {
            $current = $this->db->fetchOne('SELECT session_version FROM user WHERE id = ? AND account_status = ? FOR UPDATE', [$id, $status]);
            if ($current === false || (int) $current !== $version) {
                return null;
            }
            return $operation($this->find($id, true));
        });
    }

    /** @param list<string> $hashes */
    public function save(int $id, string $ciphertext, int $step, array $hashes): void
    {
        $this->db->executeStatement('INSERT INTO account_mfa (user_id, ciphertext, last_step, recovery) VALUES (?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE ciphertext = VALUES(ciphertext), last_step = VALUES(last_step), recovery = VALUES(recovery)',
            [$id, $ciphertext, $step, json_encode($hashes, JSON_THROW_ON_ERROR)]);
    }

    public function requirePasskeyCode(int $id, bool $required): void
    {
        $this->db->update('account_mfa', ['require_passkey_code' => (int) $required], ['user_id' => $id]);
    }

    public function remove(int $id): void
    {
        $this->db->delete('account_mfa', ['user_id' => $id]);
    }
}
