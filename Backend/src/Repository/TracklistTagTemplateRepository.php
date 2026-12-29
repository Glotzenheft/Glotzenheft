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

use App\Entity\TracklistTagTemplate;
use App\Entity\User;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\Persistence\ManagerRegistry;

/** @extends ServiceEntityRepository<TracklistTagTemplate> */
class TracklistTagTemplateRepository extends ServiceEntityRepository
{
    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, TracklistTagTemplate::class);
    }

    /** @return list<TracklistTagTemplate> */
    public function forUser(User $user): array
    {
        return $this->createQueryBuilder('tpl')
            ->leftJoin('tpl.tags', 'tag')->addSelect('tag')
            ->where('tpl.user = :user')->setParameter('user', $user)
            ->orderBy('tpl.name')->addOrderBy('tag.tagName')
            ->getQuery()->getResult();
    }
}
