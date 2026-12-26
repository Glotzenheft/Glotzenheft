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

namespace App\Security;

use App\Repository\UserRepository;
use Firebase\JWT\JWT;
use Firebase\JWT\Key;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\Security\Core\Exception\BadCredentialsException;
use Symfony\Component\Security\Http\AccessToken\AccessTokenHandlerInterface;
use Symfony\Component\Security\Http\Authenticator\Passport\Badge\UserBadge;

final readonly class JwtAccessTokenHandler implements AccessTokenHandlerInterface
{
    public function __construct(
        private UserRepository $users,
        #[Autowire('%env(resolve:JWT_PUBLIC_KEY_PATH)%')]
        private string $publicKeyPath,
        #[Autowire('%env(JWT_ALGORITHM)%')]
        private string $algorithm,
    ) {}

    public function getUserBadgeFrom(#[\SensitiveParameter] string $accessToken): UserBadge
    {
        $key = new Key(file_get_contents($this->publicKeyPath), $this->algorithm);
        try {
            $claims = JWT::decode($accessToken, $key);
        } catch (\UnexpectedValueException | \DomainException $exception) {
            throw new BadCredentialsException('Invalid token', 0, $exception);
        }

        if (!is_int($claims->sub ?? null) || $claims->sub < 1 || !is_int($claims->exp ?? null)) {
            throw new BadCredentialsException('Invalid token');
        }

        $user = $this->users->find($claims->sub);
        // Tokens issued before session revocation was introduced belong to version zero.
        if (!$user || ($claims->ver ?? 0) !== $user->getSessionVersion()) {
            throw new BadCredentialsException('Invalid token');
        }

        return new UserBadge($user->getUserIdentifier(), static fn () => $user);
    }
}
