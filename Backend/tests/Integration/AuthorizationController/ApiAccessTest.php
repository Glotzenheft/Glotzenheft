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

namespace App\Tests\Integration\AuthorizationController;

use App\Tests\Integration\BrowserSessionFixture;

use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\Routing\RouterInterface;

final class ApiAccessTest extends WebTestCase
{
    private const PUBLIC_ENDPOINTS = [
        'POST /api/login', 'POST /api/login/mfa', 'POST /api/register', 'POST /api/register/confirm',
        'POST /api/login/passkey', 'POST /api/login/passkey/options',
        'POST /api/password-reset/request', 'POST /api/password-reset/check', 'POST /api/password-reset/confirm',
    ];
    private const OPTIONAL_ENDPOINTS = [
        'GET /api/site',
        'GET /api/multi-search',
        'GET /api/search/multi',
        'GET /api/search/movie',
        'GET /api/search/tv',
        'GET /api/search/person',
    ];

    public function testResourceRoutesUseKnownFeaturesOnBothFirewalls(): void
    {
        $catalog = self::getContainer()->get(\App\Service\Feature\FeatureCatalog::class);
        $routes = self::getContainer()->get(RouterInterface::class)->getRouteCollection();
        $checks = [];
        foreach ($routes as $route) {
            $controller = $route->getDefault('_controller');
            if (!is_string($controller) || !preg_match('~^App\\\\Controller\\\\API\\\\(Activity|Media|Search|Statistic|Tracklist|TracklistTag)\\\\~', $controller)) {
                continue;
            }

            $attributes = (new \ReflectionMethod(...explode('::', $controller)))
                ->getAttributes(\Symfony\Component\Security\Http\Attribute\IsGranted::class);
            self::assertCount(1, $attributes, $controller);
            $key = $attributes[0]->newInstance()->attribute;
            self::assertIsString($key);
            $definition = $catalog->find($key);
            self::assertNotNull($definition, $controller);
            $path = $route->getPath();
            $mobile = str_starts_with($path, '/mobile/');
            $endpoint = implode('|', $route->getMethods()).' '.($mobile ? substr($path, 7) : $path);
            $checks[$mobile ? 'mobile' : 'browser'][$endpoint] = $key;
            self::assertSame(in_array($endpoint, self::OPTIONAL_ENDPOINTS, true), $definition->publicSearch, $endpoint);
        }
        self::assertNotEmpty($checks);
        self::assertEquals($checks['browser'], $checks['mobile']);
        self::assertSame($checks['browser']['GET /api/multi-search'], $checks['browser']['GET /api/search/multi']);
        self::assertSame($checks['browser']['GET /api/user-activities'], $checks['browser']['GET /api/activities/watch']);
    }

    public function testAnonymousRequestsRequireAuthenticationOutsideExplicitExceptions(): void
    {
        $client = BrowserSessionFixture::prepare(self::createClient());
        $router = self::getContainer()->get(RouterInterface::class);
        $exceptions = array_merge(['POST /mobile/api/login', 'POST /mobile/api/login/mfa', 'POST /mobile/api/refresh'], self::PUBLIC_ENDPOINTS, self::OPTIONAL_ENDPOINTS);
        $checked = [];

        foreach ($router->getRouteCollection() as $name => $route) {
            if (!str_starts_with($route->getPath(), '/api/') && !str_starts_with($route->getPath(), '/mobile/api/')) {
                continue;
            }

            $methods = $route->getMethods();
            self::assertNotEmpty($methods, $name);
            $params = array_fill_keys($route->compile()->getPathVariables(), 1);
            foreach ($methods as $method) {
                $endpoint = $method.' '.$route->getPath();
                if (in_array($endpoint, $exceptions, true)) {
                    continue;
                }

                $client->request($method, $router->generate($name, $params));
                self::assertSame($name, $client->getRequest()->attributes->get('_route'), $endpoint);
                self::assertSame(401, $client->getResponse()->getStatusCode(), $endpoint);
                self::assertResponseHeaderSame('Content-Type', 'application/json');
                $checked[] = $endpoint;
            }
        }

        self::assertContains('GET /api/auth/check', $checked);
        self::assertContains('GET /mobile/api/tracklists', $checked);
    }

    public function testAnonymousLoginAndRegistrationReachInputValidation(): void
    {
        $client = BrowserSessionFixture::prepare(self::createClient());
        foreach (self::PUBLIC_ENDPOINTS as $endpoint) {
            [$method, $path] = explode(' ', $endpoint);
            $expected = $path === '/api/login/passkey/options' ? 200 : 422;
            $client->jsonRequest($method, $path, []);
            self::assertResponseStatusCodeSame($expected, $endpoint);

            // A stale header must not prevent a new login or registration.
            $client->jsonRequest($method, $path, [], ['HTTP_AUTHORIZATION' => 'Bearer invalid']);
            self::assertResponseStatusCodeSame($expected, $endpoint);
        }
    }

    public function testOptionalSearchRejectsInvalidCredentialsWithoutFallingBackToAnonymous(): void
    {
        $client = BrowserSessionFixture::prepare(self::createClient());
        foreach (self::OPTIONAL_ENDPOINTS as $endpoint) {
            [$method, $path] = explode(' ', $endpoint);
            foreach (['Bearer invalid', 'Basic invalid', 'Bearer'] as $header) {
                $client->request($method, $path, server: ['HTTP_AUTHORIZATION' => $header]);
                self::assertResponseStatusCodeSame(401, $endpoint);
                self::assertJsonStringEqualsJsonString('{"error":"Unsupported credentials"}', $client->getResponse()->getContent());
            }

            // Empty input reaches validation without making a TMDB request.
            if ($path !== '/api/multi-search' && $path !== '/api/site') {
                $client->request($method, $path, ['q' => '']);
                self::assertResponseStatusCodeSame(422, $endpoint);
            }
        }
    }
}
