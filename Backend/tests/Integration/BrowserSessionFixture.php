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

namespace App\Tests\Integration;

use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Component\BrowserKit\Cookie;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\HttpKernelInterface;

final class BrowserSessionFixture
{
    private const CSRF = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

    public static function prepare(KernelBrowser $client): KernelBrowser
    {
        $client->getCookieJar()->set(new Cookie('XSRF-TOKEN', self::CSRF));
        $client->setServerParameter('HTTP_X_XSRF_TOKEN', self::CSRF);
        return $client;
    }

    /** @return array<string, string> */
    public static function login(HttpKernelInterface $kernel, string $username): array
    {
        $cookies = ['XSRF-TOKEN' => self::CSRF];
        $response = $kernel->handle(Request::create('/api/login', 'POST', cookies: $cookies,
            server: ['CONTENT_TYPE' => 'application/json', 'HTTP_X_XSRF_TOKEN' => self::CSRF],
            content: json_encode(['username' => $username, 'password' => 'test-password'], JSON_THROW_ON_ERROR)));
        foreach ($response->headers->getCookies() as $cookie) {
            if ($cookie->getName() === 'MOCKSESSID' && $response->isSuccessful()) {
                return $cookies + [$cookie->getName() => $cookie->getValue()];
            }
        }
        throw new \RuntimeException('Expected session cookie, HTTP '.$response->getStatusCode());
    }

    /** @param array<string, string> $cookies */
    public static function request(array $cookies, string $url, string $method = 'GET'): Request
    {
        return Request::create($url, $method, cookies: $cookies, server: ['HTTP_X_XSRF_TOKEN' => self::CSRF]);
    }
}
