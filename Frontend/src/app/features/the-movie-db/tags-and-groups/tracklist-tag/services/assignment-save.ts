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

import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MessageService } from '@openng/optimus-ui/api';
import { DynamicDialogConfig, DynamicDialogRef } from '@openng/optimus-ui/dynamicdialog';
import { finalize, Observable } from 'rxjs';
import { getMessageObject } from '../../../../../shared/variables/message-vars';
import { TagChanges } from './tracklist-tag-association.service';

export interface AssignmentData {
    save: (changes: TagChanges) => Observable<void>;
}

type AssignmentLabel = 'Tags' | 'Tracklisten';

function describeChanges({ added, removed }: TagChanges, label: AssignmentLabel): string {
    const singular = label === 'Tags' ? 'Tag' : 'Trackliste';
    const count = (n: number) => `${n} ${n === 1 ? singular : label}`;
    const parts: string[] = [];
    if (added.length) parts.push(`${count(added.length)} hinzugefügt`);
    if (removed.length) parts.push(`${count(removed.length)} entfernt`);
    return parts.length ? parts.join(' und ') + '.' : 'Ursprüngliche Auswahl wiederhergestellt.';
}

export class AssignmentSave {
    private readonly destroyRef = inject(DestroyRef);
    private readonly messages = inject(MessageService);
    private readonly ref = inject(DynamicDialogRef);
    private readonly persist: AssignmentData['save'] =
        inject(DynamicDialogConfig).data.save;
    readonly saving = signal(false);
    // POST may already have succeeded when the subsequent DELETE fails.
    private readonly persistedAdditions = new Set<number>();

    get partiallySaved(): boolean {
        return this.persistedAdditions.size > 0;
    }

    cancel(): void {
        if (!this.saving()) this.ref.close(this.partiallySaved);
    }

    submit(changes: TagChanges, label: AssignmentLabel): void {
        if (this.saving()) return;
        const added = changes.added.filter(id => !this.persistedAdditions.has(id));
        const removed = [...changes.removed];
        for (const id of this.persistedAdditions) {
            if (!changes.added.includes(id)) removed.push(id);
        }
        this.saving.set(true);
        this.persist({ added, removed }).pipe(
            finalize(() => this.saving.set(false)),
            takeUntilDestroyed(this.destroyRef),
        ).subscribe({
            next: () => added.forEach(id => this.persistedAdditions.add(id)),
            complete: () => {
                if (this.destroyRef.destroyed) return;
                this.messages.add(getMessageObject('success', label + ' gespeichert', describeChanges(changes, label)));
                this.ref.close(true);
            },
            error: () => this.messages.add(getMessageObject('error', 'Speichern fehlgeschlagen',
                this.partiallySaved
                    ? 'Neue Verknüpfungen wurden gespeichert. Bitte versuche das Entfernen erneut.'
                    : 'Die Verknüpfungen konnten nicht gespeichert werden. Bitte versuche es erneut.')),
        });
    }
}
