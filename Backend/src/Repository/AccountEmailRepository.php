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

final readonly class AccountEmailRepository
{
    private const CLEAR_RESET = ['reset_digest' => null, 'reset_expires_at' => null, 'reset_version' => null];

    public function __construct(private Connection $db) {}

    /** @return array<string,mixed> */
    public function find(int $id): array
    {
        return $this->db->fetchAssociative('SELECT * FROM account_email WHERE user_id = ?', [$id]) ?: [];
    }

    public function taken(string $address): bool
    {
        return (bool) $this->db->fetchOne('SELECT 1 FROM account_email WHERE address = ?', [$address]);
    }

    // Lock the parent even on the first request, before a challenge exists.
    public function locked(int $id, callable $operation): mixed
    {
        return $this->db->transactional(function () use ($id, $operation) {
            $this->db->fetchOne('SELECT id FROM user WHERE id = ? FOR UPDATE', [$id]);
            $row = $this->db->fetchAssociative('SELECT * FROM account_email WHERE user_id = ? FOR UPDATE', [$id]);
            return $operation($row ?: []);
        });
    }

    public function issue(int $id, string $address, string $digest, int $expires, string $purpose): void
    {
        $this->db->executeStatement('INSERT INTO account_email (user_id, pending, digest, expires_at, purpose, failures)
            VALUES (?, ?, ?, ?, ?, 0) ON DUPLICATE KEY UPDATE pending = VALUES(pending), purpose = VALUES(purpose),
            digest = VALUES(digest), expires_at = VALUES(expires_at), failures = 0',
            [$id, $address, $digest, $expires, $purpose]);
    }

    public function issueReset(string $address, string $digest, int $now, ?int $target = null): bool
    {
        $id = $this->db->fetchOne('SELECT user_id FROM account_email WHERE address = ?', [$address]);
        if ($id === false || ($target !== null && (int) $id !== $target)) {
            return false;
        }
        return $this->locked((int) $id, function (array $row) use ($id, $address, $digest, $now): bool {
            if (($row['address'] ?? null) !== $address || !isset($row['verified_at'])
                || ($row['reset_expires_at'] ?? 0) > $now + 900 - 60) {
                return false;
            }
            $version = $this->db->fetchOne("SELECT session_version FROM user WHERE id = ? AND account_status = 'active' FOR UPDATE", [$id]);
            if ($version === false) {
                return false;
            }
            $this->db->update('account_email', [
                'reset_digest' => $digest, 'reset_expires_at' => $now + 900, 'reset_version' => $version,
            ], ['user_id' => $id]);
            return true;
        });
    }

    public function resetOwner(string $digest): ?int
    {
        $id = $this->db->fetchOne("SELECT e.user_id FROM account_email e JOIN user u ON u.id = e.user_id
            WHERE e.reset_digest = ? AND e.reset_expires_at > ? AND e.reset_version = u.session_version
            AND e.address IS NOT NULL AND e.verified_at IS NOT NULL AND u.account_status = 'active'", [$digest, time()]);
        return $id === false ? null : (int) $id;
    }

    public function clearReset(int $id): void
    {
        $this->db->update('account_email', self::CLEAR_RESET, ['user_id' => $id]);
    }

    public function remove(int $id): void
    {
        $this->db->delete('account_email', ['user_id' => $id]);
    }

    public function protect(int $id, bool $enabled): void
    {
        $this->consume($id);
        $this->db->update('account_email', ['require_email_code' => (int) $enabled], ['user_id' => $id]);
    }

    public function fail(int $id): void
    {
        $this->db->executeStatement('UPDATE account_email SET failures = failures + 1 WHERE user_id = ?', [$id]);
    }

    public function consume(int $id, ?string $address = null): void
    {
        $fields = ['pending' => null, 'digest' => null, 'expires_at' => null, 'failures' => 0, 'purpose' => 'add'];
        if ($address !== null) {
            $fields += ['address' => $address, 'verified_at' => time()] + self::CLEAR_RESET;
        }
        $this->db->update('account_email', $fields, ['user_id' => $id]);
    }
}
