import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from '@openng/optimus-ui/button';
import { SfwService } from '../../core/settings/sfw.service';
import { ToggleSwitch } from '@openng/optimus-ui/toggleswitch';
import { Select } from '@openng/optimus-ui/select';
import { SliderModule } from '@openng/optimus-ui/slider';
import { IMAGE_MODES, SettingsService } from '../../core/settings/settings.service';
import { AppearanceControlsComponent } from './appearance-controls.component';

@Component({
    selector: 'app-settings',
    imports: [Button, AppearanceControlsComponent, FormsModule, ToggleSwitch, Select, SliderModule],
    templateUrl: './settings.component.html',
    styleUrl: './settings.component.css',
})
export class SettingsComponent {
    readonly imageModes = [...IMAGE_MODES];
    readonly sfw = inject(SfwService);
    readonly settings = inject(SettingsService);
    private pending?: Promise<void>;

    async changeSfw(enabled: boolean): Promise<void> {
        if (this.pending) return;
        this.pending = this.sfw.save(enabled);
        await this.pending;
        this.pending = undefined;
    }

    // Do not request the next page with the previous server-side visibility.
    async canLeave(): Promise<boolean> {
        if (!this.pending) return true;
        await this.pending;
        return this.sfw.status() !== 'saveError';
    }
}
