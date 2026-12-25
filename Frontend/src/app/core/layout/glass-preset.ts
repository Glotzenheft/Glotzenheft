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

import { definePreset } from '@openng/optimus-ui-themes';
import Aura from '@openng/optimus-ui-themes/aura';

const ink = 'var(--glass-ink)';
const muted = 'var(--glass-muted)';
const hover = 'var(--glass-hover)';
const line = 'var(--glass-line)';
const edge = 'var(--glass-edge)';
const tint = 'var(--glass-tint)';
const overlay = 'var(--glass-overlay)';
const popup = { background: overlay, borderColor: edge, color: ink };
const icon = { color: muted, focusColor: ink, activeColor: ink };

const glass = {
    text: { color: ink, hoverColor: ink, mutedColor: muted, hoverMutedColor: ink },
    primary: {
        color: 'var(--action-primary)',
        hoverColor: 'var(--primary-hover)',
        activeColor: 'var(--primary-active)',
        contrastColor: 'var(--primary-contrast)',
    },
    highlight: {
        background: 'var(--glass-selected)',
        focusBackground: 'rgb(16 185 129 / 40%)',
        color: ink,
        focusColor: ink,
    },
    content: { background: tint, borderColor: line, hoverBackground: hover },
    formField: {
        background: tint,
        borderColor: edge,
        hoverBorderColor: muted,
        color: ink,
        filledBackground: tint,
        filledHoverBackground: hover,
        filledFocusBackground: tint,
        placeholderColor: muted,
        iconColor: muted,
        disabledBackground: hover,
        disabledColor: muted,
        floatLabelColor: muted,
        floatLabelActiveColor: muted,
        floatLabelFocusColor: 'var(--action-primary)',
        invalidPlaceholderColor: 'var(--action-danger)',
    },
    overlay: { modal: popup, select: popup, popover: popup },
    list: { option: { focusBackground: hover, icon } },
    navigation: { item: { focusBackground: hover, activeBackground: hover, icon }, submenuIcon: icon },
};

const secondary = {
    background: hover,
    hoverBackground: edge,
    activeBackground: line,
    borderColor: edge,
    hoverBorderColor: muted,
    activeBorderColor: edge,
    color: ink,
    hoverColor: ink,
    activeColor: ink,
};
const buttons = {
    root: { secondary },
    outlined: {
        secondary: { color: ink, borderColor: edge, hoverBackground: hover, activeBackground: line },
    },
    text: { secondary: { color: ink, hoverBackground: hover, activeBackground: line } },
};
const calendar = { dropdown: secondary, today: { background: edge, color: ink } };
const tooltip = { root: { background: overlay, color: ink } };
const pill = { borderRadius: '2rem' };

export const glassPreset = definePreset(Aura, {
    semantic: {
        colorScheme: { light: glass, dark: glass },
        formField: { borderRadius: '0.875rem' },
        content: { borderRadius: '1rem' },
        navigation: { item: { borderRadius: '0.75rem' } },
        list: { option: { borderRadius: '0.75rem' } },
    },
    components: {
        button: { root: pill, colorScheme: { light: buttons, dark: buttons } },
        splitbutton: { root: pill },
        tag: { root: pill },
        datepicker: {
            header: { background: 'transparent' },
            colorScheme: { light: calendar, dark: calendar },
        },
        menu: { root: popup },
        tieredmenu: { root: popup },
        tooltip: { root: { borderRadius: '0.875rem' }, colorScheme: { light: tooltip, dark: tooltip } },
    },
});
