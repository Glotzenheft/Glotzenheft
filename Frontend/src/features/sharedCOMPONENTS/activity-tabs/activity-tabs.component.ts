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

import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, NavigationEnd } from '@angular/router';
import { TabsModule } from '@openng/optimus-ui/tabs';
import { filter } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-activity-tabs',
    standalone: true,
    imports: [CommonModule, TabsModule],
    templateUrl: './activity-tabs.component.html',
    styleUrls: ['./activity-tabs.component.css'],
})
export class ActivityTabsComponent implements OnInit {
    public readonly tabs = [
        { route: 'watched', label: 'Geschaut' },
        { route: 'completed', label: 'Abgeschlossen' },
        { route: 'started', label: 'Gestartet' },
        { route: 'archive', label: 'Episodenarchiv' },
        { route: 'season-archive', label: 'Staffelarchiv' },
    ];

    public currentTab: string = this.tabs[0].route;

    constructor(private router: Router, private route: ActivatedRoute) {
        // Reagiere auf Änderungen in der URL, um den aktiven Tab zu synchronisieren
        this.router.events
            .pipe(
                filter((event): event is NavigationEnd => event instanceof NavigationEnd),
                takeUntilDestroyed()
            )
            .subscribe((event: NavigationEnd) => {
                this.updateCurrentTabFromUrl(event.urlAfterRedirects);
            });
    }

    ngOnInit() {
        this.updateCurrentTabFromUrl(this.router.url);
    }

    /**
     * Wird aufgerufen, wenn der Benutzer auf einen Tab klickt.
     * Das Event von p-tabs kann string oder number sein, wir behandeln es als string.
     */
    public onTabChange(event: string | number | undefined) {
        if (event === undefined) return;
        const newTabRoute = event.toString();
        this.currentTab = newTabRoute;
        void this.router.navigate([newTabRoute], { relativeTo: this.route });
    }

    /**
     * Extrahiert das letzte Segment aus der URL und setzt den passenden Tab als aktiv.
     */
    private updateCurrentTabFromUrl(url: string): void {
        const urlSegments = url.split('/');
        const lastSegment = urlSegments[urlSegments.length - 1];

        if (this.tabs.some(tab => tab.route === lastSegment)) {
            this.currentTab = lastSegment;
        }
    }
}