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

import { formatTracklistDate } from '../../../../tracklists/tracklist/utils/tracklist-form.utils';
import { activityRange, ActivityPeriod } from './activity-period';

describe('Tracklist activity periods', () => {
    const examples: [ActivityPeriod, string][] = [
        ['today', '2026-12-21'], ['week', '2026-12-21'], ['month', '2026-12-01'], ['year', '2026-01-01'],
        [30, '2026-11-21'], [90, '2026-09-22'], [180, '2026-06-24'],
        ['oneYear', '2025-12-21'], ['fiveYears', '2021-12-21'],
    ];
    it.each(examples)('starts %s on %s and includes the local current day', (period, start) => {
        const { from, to } = activityRange(period, new Date(2026, 11, 21, 0, 15));
        expect(formatTracklistDate(from)).toBe(start);
        expect(formatTracklistDate(to)).toBe('2026-12-21');
    });

    it('starts on Monday across a year boundary and clamps leap days', () => {
        expect(formatTracklistDate(activityRange('week', new Date(2027, 0, 3)).from)).toBe('2026-12-28');
        expect(formatTracklistDate(activityRange('oneYear', new Date(2024, 1, 29)).from)).toBe('2023-02-28');
    });
});
