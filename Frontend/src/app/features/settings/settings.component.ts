import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ToggleSwitch } from '@openng/optimus-ui/toggleswitch';
import { Select } from '@openng/optimus-ui/select';
import { SliderModule } from '@openng/optimus-ui/slider';
import { IMAGE_MODES, SettingsService } from '../../core/settings/settings.service';
import { AppearanceControlsComponent } from './appearance-controls.component';

@Component({
    selector: 'app-settings',
    imports: [AppearanceControlsComponent, FormsModule, ToggleSwitch, Select, SliderModule],
    templateUrl: './settings.component.html',
    styleUrl: './settings.component.css',
})
export class SettingsComponent {
    readonly imageModes = [...IMAGE_MODES];
    readonly settings = inject(SettingsService);
}
