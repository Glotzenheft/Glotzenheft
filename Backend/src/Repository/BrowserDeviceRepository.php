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

use App\Entity\BrowserDevice;
use App\Entity\User;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\Persistence\ManagerRegistry;
use SortDirection;

/** @extends ServiceEntityRepository<BrowserDevice> */
final class BrowserDeviceRepository extends ServiceEntityRepository
{
    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, BrowserDevice::class);
    }

    public function add(BrowserDevice $device): void
    {
        $em = $this->getEntityManager();
        $em->getConnection()->executeStatement('DELETE FROM browser_device WHERE expires_at <= ?', [$device->createdAt]);
        $em->persist($device);
        $em->flush();
    }

    /** @return list<array{id: string, label: string, createdAt: int, lastActive: int, expiresAt: int, remembered: int}> */
    public function activeFor(User $user, int $now): array
    {
        return $this->createQueryBuilder('d')
            ->select('d.id, d.label, d.createdAt, d.lastActive, d.expiresAt, CASE WHEN d.tokenHash IS NULL THEN 0 ELSE 1 END AS remembered')
            ->where('d.user = :user AND d.version = :version AND d.expiresAt > :now')
            ->setParameter('user', $user)->setParameter('version', $user->getSessionVersion())->setParameter('now', $now)
            ->orderBy('d.lastActive', SortDirection::Descending)->addOrderBy('d.id', SortDirection::Ascending)
            ->getQuery()->getArrayResult();
    }

    public function valid(string $id, int $generation, int $now): bool
    {
        return (bool) $this->getEntityManager()->getConnection()->fetchOne(
            'SELECT 1 FROM browser_device WHERE id = ? AND generation = ? AND expires_at > ?',
            [$id, $generation, $now],
        );
    }

    public function touch(string $id, int $generation, int $now, int $deadline): void
    {
        $this->getEntityManager()->getConnection()->executeStatement(
            'UPDATE browser_device SET last_active = ?, expires_at = IF(token_hash IS NULL, ?, expires_at)
             WHERE id = ? AND generation = ? AND last_active < ?',
            [$now, $deadline, $id, $generation, $now],
        );
    }

    public function rotate(BrowserDevice $device, string $nextHash, int $now): bool
    {
        // Only one simultaneous restoration can consume the previous cookie.
        return 1 === $this->getEntityManager()->getConnection()->executeStatement(
            'UPDATE browser_device SET token_hash = ?, generation = generation + 1, last_active = ?
             WHERE id = ? AND token_hash = ? AND expires_at > ?',
            [$nextHash, $now, $device->id, $device->tokenHash, $now],
        );
    }

    public function revoke(User $user, ?string $id = null): int
    {
        $query = $this->createQueryBuilder('d')->delete()->where('d.user = :user')->setParameter('user', $user);
        if ($id !== null) {
            $query->andWhere('d.id = :id')->setParameter('id', $id);
        }

        return $query->getQuery()->execute();
    }

    public function removeSession(string $id, int $generation): void
    {
        $this->getEntityManager()->getConnection()->delete('browser_device', ['id' => $id, 'generation' => $generation]);
    }

    public function forget(string $tokenHash): void
    {
        $this->getEntityManager()->getConnection()->delete('browser_device', ['token_hash' => $tokenHash]);
    }
}
