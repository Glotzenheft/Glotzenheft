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

export type ActivityPeriod = 'custom' | 'today' | 'week' | 'month' | 'year' | 30 | 90 | 180 | 'oneYear' | 'fiveYears';

export const activityPeriods = [
    { label: 'Benutzerdefiniert', value: 'custom' },
    { label: 'Heute', value: 'today' },
    { label: 'Diese Woche', value: 'week' },
    { label: 'Diesen Monat', value: 'month' },
    { label: 'Dieses Jahr', value: 'year' },
    { label: '1 Monat', value: 30 },
    { label: '3 Monate', value: 90 },
    { label: '6 Monate', value: 180 },
    { label: '1 Jahr', value: 'oneYear' },
    { label: '5 Jahre', value: 'fiveYears' },
] satisfies { label: string; value: ActivityPeriod }[];

export function activityRange(period: ActivityPeriod, today: Date) {
    if (period === 'custom') return { from: null, to: null };
    const to = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const from = new Date(to);
    if (typeof period === 'number') {
        from.setDate(to.getDate() - period);
    } else if (period === 'week') {
        from.setDate(to.getDate() - (to.getDay() + 6) % 7);
    } else if (period === 'month') {
        from.setDate(1);
    } else if (period === 'year') {
        from.setMonth(0, 1);
    } else if (period === 'oneYear' || period === 'fiveYears') {
        from.setFullYear(to.getFullYear() - (period === 'oneYear' ? 1 : 5));
        if (from.getMonth() !== to.getMonth()) from.setDate(0);
    }
    return { from, to };
}
