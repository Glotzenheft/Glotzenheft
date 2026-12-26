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

use Symfony\Component\Routing\Loader\Configurator\RoutingConfigurator;

return static function (RoutingConfigurator $routes): void {
    // Share resource controllers only. Account mutations and backups stay browser-only.
    foreach (['Activity', 'Media', 'Search', 'Statistic', 'Tracklist', 'TracklistTag'] as $directory) {
        $routes->import('../../src/Controller/API/'.$directory.'/', 'attribute')
            ->prefix('/mobile')->namePrefix('mobile_')->stateless();
    }
};
