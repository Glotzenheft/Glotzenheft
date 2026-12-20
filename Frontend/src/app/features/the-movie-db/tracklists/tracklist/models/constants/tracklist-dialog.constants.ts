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

export const TRACKLIST_DIALOG_SIZE = {
    width: '60vw',
    maxWidth: '64rem',
    maxHeight: 'calc(100dvh - 1rem)',
};
export const TRACKLIST_DIALOG_BREAKPOINTS = { '1200px': '75vw', '960px': '90vw', '640px': '96vw' };

export const TRACKLIST_EDITOR_CONTENT_STYLE = { overflow: 'auto', minWidth: '0', paddingBottom: '.5rem' };
export const TAG_ASSIGNMENT_DIALOG_OPTIONS = {
    showHeader: false,
    ariaLabelledBy: 'tag-editor-title',
    closable: false,
    closeOnEscape: false,
    focusOnShow: false,
    contentStyle: TRACKLIST_EDITOR_CONTENT_STYLE,
};
