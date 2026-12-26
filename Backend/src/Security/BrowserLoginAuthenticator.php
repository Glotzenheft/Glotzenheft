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

use App\Entity\User;
use App\Model\Request\User\LoginRequestDto;
use App\Service\Authorization\AuthorizationService;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Exception\UnprocessableEntityHttpException;
use Symfony\Component\HttpKernel\Exception\UnsupportedMediaTypeHttpException;
use Symfony\Component\Security\Core\Authentication\AuthenticationMethod;
use Symfony\Component\Security\Core\Authentication\Token\TokenInterface;
use Symfony\Component\Security\Core\Exception\AuthenticationException;
use Symfony\Component\Security\Core\Exception\BadCredentialsException;
use Symfony\Component\Security\Http\Authenticator\AbstractAuthenticator;
use Symfony\Component\Security\Http\Authenticator\InteractiveAuthenticatorInterface;
use Symfony\Component\Security\Http\Authenticator\Passport\Badge\AuthenticationMethodBadge;
use Symfony\Component\Security\Http\Authenticator\Passport\Badge\UserBadge;
use Symfony\Component\Security\Http\Authenticator\Passport\Passport;
use Symfony\Component\Security\Http\Authenticator\Passport\SelfValidatingPassport;
use Symfony\Component\Validator\Validator\ValidatorInterface;

final class BrowserLoginAuthenticator extends AbstractAuthenticator implements InteractiveAuthenticatorInterface
{
    public function __construct(
        private readonly BrowserDevices $devices,
        private readonly AuthorizationService $accounts,
        private readonly ValidatorInterface $validator,
    ) {}

    public function isInteractive(): bool
    {
        return true;
    }

    public function supports(Request $request): bool
    {
        return $request->attributes->get('_route') === 'login';
    }

    public function authenticate(Request $request): Passport
    {
        if ($request->getContentTypeFormat() !== 'json') {
            throw new UnsupportedMediaTypeHttpException();
        }
        $body = $request->toArray();
        if (!is_string($body['username'] ?? null) || !is_string($body['password'] ?? null)
            || !is_bool($body['remember'] ?? false)) {
            throw new UnprocessableEntityHttpException('Missing credentials');
        }
        $data = new LoginRequestDto($body['username'], $body['password'], $body['remember'] ?? false);
        if (count($this->validator->validate($data))) {
            throw new UnprocessableEntityHttpException('Invalid credentials');
        }
        $user = $this->accounts->loginUser($data, $request->getClientIp() ?? 'unknown');
        if (!$user) {
            throw new BadCredentialsException();
        }

        $request->attributes->set('_remember', $data->remember);
        return new SelfValidatingPassport(
            new UserBadge($user->getUserIdentifier(), static fn () => $user),
            [new AuthenticationMethodBadge(AuthenticationMethod::PASSWORD)],
        );
    }

    public function onAuthenticationSuccess(Request $request, TokenInterface $token, string $firewallName): ?JsonResponse
    {
        $user = $token->getUser();
        if (!$user instanceof User) {
            throw new BadCredentialsException();
        }
        $this->devices->login($request, $user, $request->attributes->getBoolean('_remember'));
        return null;
    }

    public function onAuthenticationFailure(Request $request, AuthenticationException $exception): JsonResponse
    {
        return new JsonResponse(['error' => 'Invalid credentials'], 401);
    }
}
