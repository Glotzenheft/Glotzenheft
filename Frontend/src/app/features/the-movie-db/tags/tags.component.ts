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

import { FeatureAccess } from '../../../core/auth/feature-access';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { isActive, Router, RouterOutlet } from '@angular/router';
import { Tab, TabList, Tabs } from '@openng/optimus-ui/tabs';
import { TRACKLIST_TAG_URLS } from '../../../core/constants/urls.constants';

@Component({
    selector: 'app-tags',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Tab, TabList, Tabs, RouterOutlet],
    template: `
        <p-tabs [value]="templatesActive() ? urls.templates : urls.overview" (valueChange)="selectTab($event)">
            <p-tablist>
                <p-tab [value]="urls.overview">Tags</p-tab>
                @if (access.visible('tags.templates')) {
                    <p-tab [value]="urls.templates">Tag-Vorlagen</p-tab>
                }
            </p-tablist>
        </p-tabs>
        <router-outlet />
    `,
})
export class TagsComponent {
    readonly access = inject(FeatureAccess);
    private readonly router = inject(Router);
    readonly urls = TRACKLIST_TAG_URLS;
    readonly templatesActive = isActive('/' + this.urls.templates, this.router);

    selectTab(tab: string | number | undefined): void {
        if (tab === this.urls.overview || tab === this.urls.templates) {
            void this.router.navigateByUrl('/' + tab);
        }
    }
}
