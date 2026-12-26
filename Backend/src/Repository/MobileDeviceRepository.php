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

use App\Entity\MobileDevice;
use App\Entity\MobileRefreshToken;
use App\Entity\User;
use App\Enum\AccountStatus;
use App\Enum\SecurityEventType;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\DBAL\Connection;
use Doctrine\Persistence\ManagerRegistry;
use SortDirection;

/** @extends ServiceEntityRepository<MobileDevice> */
final class MobileDeviceRepository extends ServiceEntityRepository
{
    public function __construct(ManagerRegistry $registry, private readonly SecurityEventRepository $events)
    {
        parent::__construct($registry, MobileDevice::class);
    }

    public function add(MobileDevice $device, string $refreshHash): void
    {
        $em = $this->getEntityManager();
        $em->getConnection()->executeStatement('DELETE FROM mobile_device WHERE expires_at <= ?', [$device->createdAt]);
        $em->persist($device);
        $em->persist(new MobileRefreshToken($refreshHash, $device));
        $em->flush();
    }

    public function authenticate(string $hash, int $now): ?MobileDevice
    {
        $device = $this->findOneBy(['accessHash' => $hash]);
        if (!$device || $device->expiresAt <= $now || $device->accessExpiresAt <= $now
            || $device->version !== $device->user->getSessionVersion() || !$device->user->getAccountStatus()->allowsLogin()) {
            return null;
        }
        if ($device->lastActive < $now - 60) {
            $this->getEntityManager()->getConnection()->executeStatement(
                'UPDATE mobile_device SET last_active = ? WHERE id = ? AND last_active < ?',
                [$now, $device->id, $now],
            );
        }

        return $device;
    }

    /** Return the remaining lifetime of the family, or null on rejection. */
    public function rotate(string $oldHash, string $newHash, string $accessHash, int $now, int $accessUntil): ?int
    {
        return $this->getEntityManager()->getConnection()->transactional(function (Connection $db) use (
            $oldHash, $newHash, $accessHash, $now, $accessUntil,
        ): ?int {
            // Lock both the presented credential and its device before deciding whether it was used.
            $row = $db->fetchAssociative(
                'SELECT t.consumed_at, d.id, d.user_id, d.expires_at
                 FROM mobile_refresh_token t JOIN mobile_device d ON d.id = t.device_id
                 JOIN `user` u ON u.id = d.user_id
                 WHERE t.token_hash = ? AND d.expires_at > ? AND u.session_version = d.version
                 AND u.account_status = ? FOR UPDATE',
                [$oldHash, $now, AccountStatus::ACTIVE->value],
            );
            if (!$row) {
                return null;
            }
            $id = $row['id'];
            if ($row['consumed_at'] !== null) {
                // Commit revocation before reporting reuse, including any newer credentials.
                $this->events->record((int) $row['user_id'], SecurityEventType::REFRESH_REUSED);
                $db->delete('mobile_device', ['id' => $id]);
                return null;
            }

            $db->update('mobile_refresh_token', ['consumed_at' => $now], ['token_hash' => $oldHash]);
            $db->insert('mobile_refresh_token', ['token_hash' => $newHash, 'device_id' => $id]);
            $db->update('mobile_device', [
                'access_hash' => $accessHash,
                'access_expires_at' => min($accessUntil, $row['expires_at']),
                'last_active' => $now,
            ], ['id' => $id]);

            return $row['expires_at'] - $now;
        });
    }

    /** @return list<array{id: string, label: string, createdAt: int, lastActive: int, expiresAt: int}> */
    public function activeFor(User $user, int $now): array
    {
        return $this->createQueryBuilder('d')
            ->select('d.id, d.label, d.createdAt, d.lastActive, d.expiresAt')
            ->where('d.user = :user AND d.version = :version AND d.expiresAt > :now')
            ->setParameter('user', $user)->setParameter('version', $user->getSessionVersion())->setParameter('now', $now)
            ->orderBy('d.lastActive', SortDirection::Descending)
            ->getQuery()->getArrayResult();
    }

    public function revoke(User $user, ?string $id): int
    {
        $criteria = ['user_id' => $user->getId()];
        if ($id !== null) {
            $criteria['id'] = $id;
        }

        return $this->getEntityManager()->getConnection()->delete('mobile_device', $criteria);
    }
}
