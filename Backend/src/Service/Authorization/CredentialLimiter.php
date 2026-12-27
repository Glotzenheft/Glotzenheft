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

use Symfony\Component\DependencyInjection\Attribute\Target;
use Symfony\Component\HttpKernel\Exception\TooManyRequestsHttpException;
use Symfony\Component\RateLimiter\LimiterInterface;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;

final readonly class CredentialLimiter
{
    public function __construct(
        #[Target('mobile_refresh')]
        private RateLimiterFactoryInterface $mobileRefreshLimiter,
        #[Target('login_ip')]
        private RateLimiterFactoryInterface $loginIpLimiter,
        #[Target('registration_ip')]
        private RateLimiterFactoryInterface $registrationIpLimiter,
        #[Target('account_password')]
        private RateLimiterFactoryInterface $accountPasswordLimiter,
    ) {}

    public function refresh(string $ip): void
    {
        $this->consume($this->mobileRefreshLimiter->create($ip));
    }

    public function login(string $ip): void
    {
        $this->consume($this->loginIpLimiter->create($ip));
    }

    public function registration(string $ip): void
    {
        $this->consume($this->registrationIpLimiter->create($ip));
    }

    public function password(string $username): LimiterInterface
    {
        $limiter = $this->accountPasswordLimiter->create(hash('sha256', mb_strtolower($username)));
        $this->consume($limiter);

        return $limiter;
    }

    private function consume(LimiterInterface $limiter): void
    {
        $limit = $limiter->consume();
        if (!$limit->isAccepted()) {
            throw new TooManyRequestsHttpException(max(1, $limit->getRetryAfter()->getTimestamp() - time()));
        }
    }
}
