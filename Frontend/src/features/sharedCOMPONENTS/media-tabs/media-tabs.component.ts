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

import {
    ChangeDetectionStrategy,
    Component,
    input,
    InputSignal,
    OnInit,
    output,
    OutputEmitterRef,
} from '@angular/core';
import { TabsModule } from '@openng/optimus-ui/tabs';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-media-tabs',
    imports: [TabsModule],
    templateUrl: './media-tabs.component.html',
    styleUrl: './media-tabs.component.css',
})
export class MediaTabsComponent implements OnInit {
    public currentTab: string = '';

    // input variables
    public inpTabList: InputSignal<string[]> = input.required<string[]>();

    // output variables
    public outChangeTab: OutputEmitterRef<string> = output<string>();

    ngOnInit(): void {
        this.currentTab = this.inpTabList()[0];
    }

    public onChangeTab = (event: string | number | undefined) => {
        if (event === undefined) return;
        this.currentTab = event.toString();
        this.outChangeTab.emit(event.toString());
    };
}
