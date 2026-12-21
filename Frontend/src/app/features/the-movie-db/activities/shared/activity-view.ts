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

export type ActivityView = 'grouped' | 'activities' | 'days';

export const activityViewOptions = [
    { label: 'Aktivität und Tagestrenner', value: 'grouped', icon: 'pi pi-list' },
    { label: 'Nur Aktivität', value: 'activities', icon: 'pi pi-play' },
    { label: 'Nur Tagestrenner', value: 'days', icon: 'pi pi-calendar' },
] satisfies { label: string; value: ActivityView; icon: string }[];

const dayFormat = new Intl.DateTimeFormat('de-DE', {
    weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC',
});

interface ActivityDay<Entry, Summary> {
    date: string;
    label: string;
    summary?: Summary;
    activities: Entry[];
}

export function groupActivityDays<Entry extends { date: string }, Summary extends { day: string }>(
    entries: Entry[], summaries: Summary[],
): ActivityDay<Entry, Summary>[] {
    const byDate = new Map(summaries.map(summary => [summary.day, summary]));
    const days: ActivityDay<Entry, Summary>[] = [];
    for (const entry of entries) {
        const date = entry.date.slice(0, 10);
        let day = days.at(-1);
        if (day?.date !== date) {
            day = { date, label: dayFormat.format(new Date(date)), summary: byDate.get(date), activities: [] };
            days.push(day);
        }
        day.activities.push(entry);
    }
    return days;
}
