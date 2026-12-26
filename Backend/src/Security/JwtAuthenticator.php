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

use Exception;
use Firebase\JWT\ExpiredException;
use Firebase\JWT\JWT;
use Firebase\JWT\Key;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Event\ControllerEvent;
use Doctrine\ORM\EntityManagerInterface;
use App\Entity\User;

readonly class JwtAuthenticator
{
    public function __construct(
        private EntityManagerInterface $entityManager,
        #[Autowire('%env(resolve:JWT_PUBLIC_KEY_PATH)%')]
        private string $publicKeyPath,
        #[Autowire('%env(JWT_ALGORITHM)%')]
        private string $jwtAlgorithm = 'RS256'
    ){}

    public function onKernelController(ControllerEvent $event): void
    {
        $auth = $event->getAttributes(IsAuthenticated::class)[0] ?? null;
        if (!$auth || ($auth->optional && !$event->getRequest()->headers->has('Authorization'))) {
            return;
        }

        $jwt = $this->extractToken($event->getRequest());
        if (!$jwt)
        {
            $event->setController(fn () => new JsonResponse(
                ['error' => 'Missing or invalid Authorization header'],
                Response::HTTP_UNAUTHORIZED
            ));
            return;
        }

        try
        {
            $decoded = JWT::decode($jwt, new Key(file_get_contents($this->publicKeyPath), $this->jwtAlgorithm));
        }
        catch (ExpiredException)
        {
            $event->setController(fn() => new JsonResponse(
                ['error' => 'Token has expired'],
                Response::HTTP_UNAUTHORIZED
            ));
            return;
        }
        catch (Exception)
        {
            $event->setController(fn() => new JsonResponse(
                ['error' => 'Invalid token'],
                Response::HTTP_UNAUTHORIZED
            ));
            return;
        }

        $user = $this->entityManager->getRepository(User::class)->find($decoded->sub);
        if (!$user || ($decoded->ver ?? 0) !== $user->getSessionVersion())
        {
            $event->setController(fn () => new JsonResponse(['error' => 'Invalid token'], Response::HTTP_UNAUTHORIZED));
            return;
        }

        $event->getRequest()->attributes->set('user_id', $user->getId());
        $event->getRequest()->attributes->set('username', $user->getUsername());
    }

    /**
     * @param Request $request
     * @return string|null
     */
    private function extractToken(Request $request): ?string
    {
        $authHeader = $request->headers->get('Authorization');
        if (!$authHeader || !str_starts_with($authHeader, 'Bearer '))
        {
            return null;
        }
        return substr($authHeader, 7);
    }
}