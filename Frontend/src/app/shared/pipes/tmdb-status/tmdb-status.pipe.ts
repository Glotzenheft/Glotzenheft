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

import {Pipe, PipeTransform} from '@angular/core';

const germanStatusNames = new Map<string, string>([
    ['rumored', 'Gerücht'],
    ['planned', 'Geplant'],
    ['in production', 'In Produktion'],
    ['post production', 'Postproduktion'],
    ['released', 'Veröffentlicht'],
    ['canceled', 'Eingestellt'],
    ['pilot', 'Pilot'],
    ['returning series', 'Wiederkehrend'],
    ['ended', 'Beendet'],
]);

@Pipe({name: 'tmdbStatus', standalone: true})
export class TmdbStatusPipe implements PipeTransform {
    transform(value: string | null | undefined): string {
        const status = value?.trim() ?? '';
        return germanStatusNames.get(status.toLowerCase()) ?? status;
    }
}
