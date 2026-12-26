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

use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Security\Http\AccessToken\AccessTokenExtractorInterface;
use Symfony\Component\Security\Http\AccessToken\HeaderAccessTokenExtractor;

final readonly class ApiTokenExtractor implements AccessTokenExtractorInterface
{
    public function __construct(private HeaderAccessTokenExtractor $header = new HeaderAccessTokenExtractor()) {}

    public function extractAccessToken(Request $request): ?string
    {
        if (in_array($request->attributes->get('_route'), ['login', 'register'], true)) {
            return null;
        }

        // Only absent credentials allow anonymous search. A malformed header must fail authentication.
        if (!$request->headers->has('Authorization')) {
            return null;
        }

        return $this->header->extractAccessToken($request) ?? '';
    }
}
