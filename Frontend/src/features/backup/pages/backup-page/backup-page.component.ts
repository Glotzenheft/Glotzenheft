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

import { ChangeDetectionStrategy, Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subject, Subscription, timer } from 'rxjs';
import { switchMap, takeUntil } from 'rxjs/operators';
import { HttpEvent, HttpEventType } from '@angular/common/http';
import { I_Backup } from '../../../../app/shared/interfaces/backup-interfaces';
import { UC_GetBackups } from '../../../../app/core/use-cases/backup/get-backups.use-case';
import { UC_CreateBackup } from '../../../../app/core/use-cases/backup/create-backup.use-case';
import { UC_UploadBackup } from '../../../../app/core/use-cases/backup/upload-backup.use-case';
import { UC_DownloadBackup } from '../../../../app/core/use-cases/backup/download-backup.use-case';
import { ButtonModule } from '@openng/optimus-ui/button';
import { TableModule } from '@openng/optimus-ui/table';
import { FileUpload, FileUploadHandlerEvent } from '@openng/optimus-ui/fileupload';
import { MessageService } from '@openng/optimus-ui/api';
import { UC_LogoutOfAccount } from '../../../../app/core/use-cases/user/log-out-of-account.use-case';
import { UC_NavigateToSpecificPage } from '../../../../app/core/use-cases/navigation/navigate-to-specific-page.use-case';
import {
    ERR_OBJECT_INVALID_AUTHENTICATION,
    getMessageObject,
} from '../../../../app/shared/variables/message-vars';
import { ROUTES_LIST } from '../../../../app/shared/variables/routes-list';
import { ProgressSpinner } from '@openng/optimus-ui/progressspinner';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-backup-page',
    standalone: true,
    imports: [
        CommonModule,
        ButtonModule,
        TableModule,
        FileUpload,
        ProgressSpinner,
    ],
    templateUrl: './backup-page.component.html',
    styleUrls: ['./backup-page.component.css'],
    providers: [
        UC_CreateBackup,
        UC_DownloadBackup,
        UC_GetBackups,
        UC_UploadBackup,
        UC_LogoutOfAccount,
        UC_NavigateToSpecificPage,
    ],
})
export class BackupPageComponent implements OnInit, OnDestroy {
    public backups: I_Backup[] = [];
    public selectedFile: File | null = null;
    public uploadProgress = 0;
    public isPolling = false;
    public isTableLoading: boolean = false;

    private destroy$ = new Subject<void>();
    private pollingSubscription: Subscription | null = null;

    constructor(
        private readonly getBackupsUseCase: UC_GetBackups,
        private readonly createBackupUseCase: UC_CreateBackup,
        private readonly uploadBackupUseCase: UC_UploadBackup,
        private readonly downloadBackupUseCase: UC_DownloadBackup,
        private readonly messageService: MessageService,
        private readonly logoutOfAccountUseCase: UC_LogoutOfAccount,
        private readonly navigateToSpecificPageUseCase: UC_NavigateToSpecificPage,
    ) {}

    ngOnInit(): void {
        this.loadBackups();
    }

    ngOnDestroy(): void {
        this.destroy$.next();
        this.destroy$.complete();
        this.stopPolling();
    }

    public loadBackups = () => {
        this.isTableLoading = true;

        this.getBackupsUseCase
            .execute()
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: (backups: I_Backup[]) => {
                    this.backups = backups;

                    const shouldPoll = backups.some(
                        (b: I_Backup) =>
                            b.status === 'pending' || b.status === 'processing',
                    );

                    if (shouldPoll && !this.isPolling) {
                        this.startPolling();
                    } else if (!shouldPoll && this.isPolling) {
                        this.stopPolling();
                    }

                    this.isTableLoading = false;
                },
                error: (err) => {
                    if (err.status === 401) {
                        // status 401 = user is not logged in anymore -> navigate to login page
                        this.logoutOfAccountUseCase.execute();
                        this.messageService.add(
                            ERR_OBJECT_INVALID_AUTHENTICATION,
                        );
                        void this.navigateToSpecificPageUseCase.execute(
                            ROUTES_LIST[10].fullUrl,
                        );
                        return;
                    }

                    this.messageService.add(
                        getMessageObject(
                            'error',
                            'Fehler beim Abrufen der Backups',
                        ),
                    );
                },
            });
    };

    public startPolling = () => {
        if (this.isPolling) return; // verhindert Doppelstarts
        this.isPolling = true;

        this.pollingSubscription = timer(0, 10000)
            .pipe(
                switchMap(() => this.getBackupsUseCase.execute()),
                takeUntil(this.destroy$),
            )
            .subscribe((backups: I_Backup[]) => {
                this.backups = backups;

                // Stoppe Polling, wenn keine Pending/Processing mehr
                if (
                    !backups.some(
                        (b) =>
                            b.status === 'pending' || b.status === 'processing',
                    )
                ) {
                    this.stopPolling();
                }
            });
    };

    public stopPolling = () => {
        this.pollingSubscription?.unsubscribe();
        this.pollingSubscription = null;
        this.isPolling = false;
    };

    public createBackup = () => {
        this.createBackupUseCase
            .execute()
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: () => {
                    this.messageService.add(
                        getMessageObject(
                            'success',
                            'Backup-Erstellung gestartet',
                        ),
                    );
                    // Warte 5 Sekunden, bevor die Backups neu geladen werden
                    timer(5000)
                        .pipe(takeUntil(this.destroy$))
                        .subscribe(() => {
                            this.loadBackups();
                        });
                },
                error: (err) => {
                    if (err.status === 401) {
                        // status 401 = user is not logged in anymore -> navigate to login page
                        this.logoutOfAccountUseCase.execute();
                        this.messageService.add(
                            ERR_OBJECT_INVALID_AUTHENTICATION,
                        );
                        void this.navigateToSpecificPageUseCase.execute(
                            ROUTES_LIST[10].fullUrl,
                        );
                        return;
                    }

                    this.messageService.add(
                        getMessageObject(
                            'error',
                            'Fehler beim Erstellen des Backups',
                        ),
                    );
                },
            });
    };

    public onFileSelected = (event: Event) => {
        const input = event.target as HTMLInputElement;
        if (input.files && input.files.length > 0) {
            this.selectedFile = input.files[0];
            this.uploadProgress = 0;
        }
    };

    public uploadBackup = (event: FileUploadHandlerEvent, uploader: any) => {
        const file = event.files?.[0];
        if (!file || file.type !== 'application/json') {
            this.messageService.add(
                getMessageObject('error', 'Keine JSON-Datei ausgewählt'),
            );
            return;
        }

        this.isTableLoading = true;

        this.uploadBackupUseCase
            .execute(file)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: (ev: HttpEvent<any>) => {
                    // Nur auf Response reagieren
                    if (ev.type === HttpEventType.Response) {
                        this.selectedFile = null;
                        this.uploadProgress = 0;
                        uploader.clear();
                        this.isTableLoading = false;
                        this.messageService.add(
                            getMessageObject(
                                'success',
                                'Backup erfolgreich hochgeladen',
                            ),
                        );

                        // Lade die Backups neu, um das Polling zu starten
                        this.loadBackups();
                    }

                    // UploadProgress aktualisieren
                    if (ev.type === HttpEventType.UploadProgress && ev.total) {
                        this.uploadProgress = Math.round(
                            100 * (ev.loaded / ev.total),
                        );
                    }
                },
                error: (err) => {
                    this.isTableLoading = false;
                    uploader.clear();

                    if (err.status === 401) {
                        this.logoutOfAccountUseCase.execute();
                        this.messageService.add(
                            ERR_OBJECT_INVALID_AUTHENTICATION,
                        );
                        void this.navigateToSpecificPageUseCase.execute(
                            ROUTES_LIST[10].fullUrl,
                        );
                        return;
                    }

                    this.messageService.add(
                        getMessageObject(
                            'error',
                            'Fehler beim Hochladen des Backups',
                        ),
                    );
                },
            });
    };

    public downloadBackup = (backupId: number) => {
        this.downloadBackupUseCase
            .execute(backupId)
            .pipe(takeUntil(this.destroy$))
            .subscribe((blob: Blob) => {
                const backup = this.backups.find(
                    (b: I_Backup) => b.id === backupId,
                );
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = backup?.filename ?? 'backup.json';
                a.click();
                window.URL.revokeObjectURL(url);
            });
    };
}
