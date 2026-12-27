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


namespace App\Service\Authorization;

use App\Entity\User;
use Psr\Cache\CacheItemPoolInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpKernel\Exception\ServiceUnavailableHttpException;

final readonly class MfaChallenges
{
    public function __construct(#[Autowire(service: 'cache.app')] private CacheItemPoolInterface $cache) {}

    private function key(string $token): string
    {
        return 'mfa.'.hash('sha256', $token);
    }

    public function create(User $user, string $purpose, bool $remember = false, ?string $ciphertext = null): string
    {
        $token = bin2hex(random_bytes(32));
        $item = $this->cache->getItem($this->key($token));
        $item->set([
            'id' => (int) $user->getId(), 'version' => $user->getSessionVersion(), 'purpose' => $purpose,
            'remember' => $remember, 'ciphertext' => $ciphertext, 'expires' => time() + 300,
        ])->expiresAfter(300);
        if (!$this->cache->save($item)) {
            throw new ServiceUnavailableHttpException();
        }
        return $token;
    }

    /** @return array{id:int,version:int,remember:bool,ciphertext:?string,purpose:string,expires:int}|null */
    public function read(string $token, string $purpose): ?array
    {
        $data = $this->cache->getItem($this->key($token))->get();
        return is_array($data) && $data['expires'] > time() && $data['purpose'] === $purpose ? $data : null;
    }

    public function forget(string $token): void
    {
        if (!$this->cache->deleteItem($this->key($token))) {
            throw new ServiceUnavailableHttpException();
        }
    }
}
