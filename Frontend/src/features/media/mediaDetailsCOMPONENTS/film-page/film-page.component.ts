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

import { FeatureAccess } from '../../../../app/core/auth/feature-access';
import { SpoilerDirective } from '../../../../app/shared/spoiler.directive';
import {
    CommonModule,
    Location,
    NgOptimizedImage
} from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    OnDestroy,
    OnInit,
    inject
} from '@angular/core';
import {
    FormBuilder,
    FormGroup,
    FormsModule,
    ReactiveFormsModule,
    Validators,
} from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { ButtonModule } from '@openng/optimus-ui/button';
import { CardModule } from '@openng/optimus-ui/card';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { PanelModule } from '@openng/optimus-ui/panel';
import { RatingModule } from '@openng/optimus-ui/rating';
import { FloatLabelModule } from '@openng/optimus-ui/floatlabel';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { MessageModule } from '@openng/optimus-ui/message';
import { MessageService } from '@openng/optimus-ui/api';
import {ActivatedRoute, Params, RouterLink} from '@angular/router';
import { Observable, Subscription } from 'rxjs';
import { DateFormattingPipe } from '../../../../pipes/date-formatting/date-formatting.pipe';
import { ProgressSpinnerModule } from '@openng/optimus-ui/progressspinner';
import { I_TracklistFormOutput } from '../../../../app/shared/interfaces/tracklist-interfaces';
import { convertTracklistStatusIntoGerman } from '../../../../app/shared/variables/tracklist';
import { MEDIA_ID_NOT_EXISTS } from '../../../../app/shared/variables/navigation-vars';
import {
    ERR_OBJECT_INVALID_AUTHENTICATION,
    getMessageObject,
} from '../../../../app/shared/variables/message-vars';
import { ROUTES_LIST } from '../../../../app/shared/variables/routes-list';
import { MEDIA_URLS } from '../../../../app/core/constants/urls.constants';
import { UC_ShortenString } from '../../../../app/core/use-cases/string/shorten-string.use-case';
import { UC_ValidateMediaURL } from '../../../../app/core/use-cases/security/validate-media-url.use-case';
import { UC_GetFilmDetails } from '../../../../app/core/use-cases/media/get-film-details.use-case';
import { UC_LogoutOfAccount } from '../../../../app/core/use-cases/user/log-out-of-account.use-case';
import {
    TMDB_POSTER_PATH,
    TMDB_ORIGINAL_IMAGE_PATH,
} from '../../../../app/shared/variables/tmdb-vars';
import { TMDB_MAIN_ROUTE } from '../../../../app/shared/variables/tmdb-route';
import { MediaTabsComponent } from '../../../sharedCOMPONENTS/media-tabs/media-tabs.component';
import { TABLIST } from '../../../../app/shared/variables/tab-lists';
import {
    I_APIRecommendationResponse,
    I_Recommendations,
} from '../../../../app/shared/interfaces/recommendation-interfaces';
import { MediaMetadataComponent } from '../media-metadata/media-metadata.component';
import { UC_NavigateToSpecificPage } from '../../../../app/core/use-cases/navigation/navigate-to-specific-page.use-case';
import { UC_getTracklistCREATEMOVIESubjectResponse } from '../../../../app/core/use-cases/media/get-tracklist-create-movie-subject-response.use-case';
import { UC_TriggerTracklistCREATEMOVIESubject } from '../../../../app/core/use-cases/media/trigger-tracklist-create-movie-subject.use-case';
import { TracklistFormularComponent } from '../tracklist-formular/tracklist-formular.component';
import { UC_GetTracklistUPDATEResponseSubject } from '../../../../app/core/use-cases/media/get-tracklist-update-response-subject.use-case';
import { UC_GetTracklistDELETEResponseSubject } from '../../../../app/core/use-cases/media/get-tracklist-delete-response-subject.use-case';
import { UC_TriggerTracklistUPDATESubject } from '../../../../app/core/use-cases/media/trigger-tracklist-update.subject.use-case';
import { UC_TriggerTracklistDELETESubject } from '../../../../app/core/use-cases/media/trigger-tracklist-delete-subject.use-case';
import { ApiRecommendationComponent } from '../api-recommendation/api-recommendation.component';
import {Tag} from '@openng/optimus-ui/tag';
import {Image} from '@openng/optimus-ui/image';
import {
    DatetimeWithUnitFormattingPipe
} from '../../../../app/shared/pipes/datetime-with-unit-formatting/datetime-with-unit-formatting.pipe';
import { DialogService, DynamicDialogRef } from '@openng/optimus-ui/dynamicdialog';
import { TracklistTagSelectionDialogComponent } from '../../../../app/features/the-movie-db/tags/tracklist-tag/components/tracklist-tag-selection-dialog/tracklist-tag-selection-dialog.component';
import { TracklistTagUnlinkDialogComponent } from '../../../../app/features/the-movie-db/tags/tracklist-tag/components/tracklist-tag-unlink-dialog/tracklist-tag-unlink-dialog.component';
import { TracklistTagAssociationService } from '../../../../app/features/the-movie-db/tags/tracklist-tag/services/tracklist-tag-association.service';
import {
    TracklistTagFormDialogComponent
} from '../../../../app/features/the-movie-db/tags/tracklist-tag/components/tracklist-tag-form-dialog/tracklist-tag-form-dialog.component';
import {TRACKLIST_TAG_URLS} from '../../../../app/core/constants/urls.constants';
import {MediaResponse} from '../../../../app/features/the-movie-db/media/models/response/media-response.dto';
import {
    TracklistResponseDto
} from '../../../../app/features/the-movie-db/tracklists/tracklist/models/response/tracklist-response.dto';
import {
    TracklistStatusEnum
} from '../../../../app/features/the-movie-db/tracklists/tracklist/models/enums/tracklist-status.enum';
import {MediaType} from '../../../../app/features/the-movie-db/media/models/enums/media-type.enum';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-film-page',
    imports: [
        SpoilerDirective,
        CommonModule,
        PanelModule,
        CardModule,
        DialogModule,
        RatingModule,
        FormsModule,
        ButtonModule,
        DateFormattingPipe,
        FloatLabelModule,
        InputTextModule,
        MessageModule,
        ReactiveFormsModule,
        ProgressSpinnerModule,
        MediaTabsComponent,
        ApiRecommendationComponent,
        MediaMetadataComponent,
        TracklistFormularComponent,
        Tag,
        Image,
        NgOptimizedImage,
        DatetimeWithUnitFormattingPipe,
        RouterLink,
    ],
    templateUrl: './film-page.component.html',
    styleUrl: './film-page.component.css',
    providers: [
        UC_GetFilmDetails,
        UC_ValidateMediaURL,
        UC_ShortenString,
        UC_LogoutOfAccount,
        UC_NavigateToSpecificPage,
        UC_getTracklistCREATEMOVIESubjectResponse,
        UC_TriggerTracklistCREATEMOVIESubject,
        UC_GetTracklistUPDATEResponseSubject,
        UC_GetTracklistDELETEResponseSubject,
        UC_TriggerTracklistDELETESubject,
        UC_TriggerTracklistUPDATESubject,
        DialogService,
    ],
})
export class FilmPageComponent implements OnInit, OnDestroy {
    readonly access = inject(FeatureAccess);
    public movieId: string | null = null;
    public hasError: boolean = false;
    public serverNotAvailablePage: boolean = false;
    public isInvalidID: boolean = false;
    public currentTab: string = TABLIST[0];
    public readonly tabsList: string[] = TABLIST;
    public movieAirDate: string | null = null;

    public filmData$: Observable<MediaResponse> | null = null;
    public trackListForm!: FormGroup;
    public visibilityStatus: number = 0;
    public selectedTracklist: TracklistResponseDto | null = null;

    public readonly POSTER_PATH: string = TMDB_POSTER_PATH;
    public originalPosterPath: string = TMDB_ORIGINAL_IMAGE_PATH;
    public isThumbnailLoading = true;
    public imageError = false;

    public readonly TMDB_ROUTE: string = TMDB_MAIN_ROUTE + 'movie/';

    public convertStatus = convertTracklistStatusIntoGerman;

    // variable for controlling the toggle status of the tracklist panels
    public isLoading: boolean = false;
    public recommendations: I_Recommendations | null = null;
    public apiRecommendations: I_APIRecommendationResponse | null = null;
    private subscription: Subscription | null = null;
    private createSubscription: Subscription | null = null;
    private updateSubscription: Subscription | null = null;
    private deleteSubscription: Subscription | null = null;

    private readonly dialogService = inject(DialogService);
    private readonly tracklistTagAssociationService = inject(TracklistTagAssociationService);
    private dialogRef: DynamicDialogRef | undefined;

    public readonly TRACKLIST_TAG_URLS = TRACKLIST_TAG_URLS;

    constructor(
        private titleService: Title,
        private readonly messageService: MessageService,
        private readonly formBuilder: FormBuilder,
        private readonly location: Location,
        private readonly validateMediaURLUseCase: UC_ValidateMediaURL,
        private readonly getFilmDetailsUseCase: UC_GetFilmDetails,
        private readonly logoutOfAccountUseCase: UC_LogoutOfAccount,
        private readonly activatedRoute: ActivatedRoute,
        private readonly navigateToSpecificPageUseCase: UC_NavigateToSpecificPage,
        private readonly getTracklistCREATEMOVIESubjectResponseUseCase: UC_getTracklistCREATEMOVIESubjectResponse,
        private readonly triggerTracklistCREATEMOVIESubjectUseCase: UC_TriggerTracklistCREATEMOVIESubject,
        private readonly getTracklistUPDATEResponseSubjectUseCase: UC_GetTracklistUPDATEResponseSubject,
        private readonly getTracklistDELETEReponseSubjectUseCase: UC_GetTracklistDELETEResponseSubject,
        private readonly triggerTracklistUPDATESubjectUseCase: UC_TriggerTracklistUPDATESubject,
        private readonly triggerTracklistDELETEsubjectUseCase: UC_TriggerTracklistDELETESubject,
    ) {}

    ngOnInit(): void {
        this.activatedRoute.params.subscribe((params: Params) => {
            this.movieId = params['id'];
            this.loadData(this.movieId);
        });

        this.createSubscription =
            this.getTracklistCREATEMOVIESubjectResponseUseCase
                .execute()
                .subscribe({
                    next: () => {
                        this.messageService.add(
                            getMessageObject(
                                'success',
                                'Tracklist erfolgreich angelegt',
                            ),
                        );
                        this.refreshPage();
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
                                'Fehler beim Anlegen der Tracklist',
                            ),
                        );
                    },
                });

        this.updateSubscription = this.getTracklistUPDATEResponseSubjectUseCase
            .execute()
            .subscribe({
                next: () => {
                    this.messageService.add(
                        getMessageObject(
                            'success',
                            'Tracklist erfolgreich gespeichert',
                        ),
                    );
                    this.refreshPage();
                },
                error: (err) => {
                    if (err.status === 401) {
                        this.logoutOfAccountUseCase.execute();
                        this.messageService.add(
                            ERR_OBJECT_INVALID_AUTHENTICATION,
                        );
                        this.navigateToSpecificPageUseCase.execute(
                            ROUTES_LIST[10].fullUrl,
                        );
                        return;
                    }

                    this.messageService.add(
                        getMessageObject(
                            'error',
                            'Fehler beim Speichern der Tracklist',
                        ),
                    );
                },
            });

        this.deleteSubscription = this.getTracklistDELETEReponseSubjectUseCase
            .execute()
            .subscribe({
                next: () => {
                    this.messageService.add(
                        getMessageObject(
                            'success',
                            'Tracklist erfolgreich gelöscht',
                        ),
                    );
                    this.refreshPage();
                },
                error: (err) => {
                    if (err.status === 401) {
                        this.logoutOfAccountUseCase.execute();
                        this.messageService.add(
                            ERR_OBJECT_INVALID_AUTHENTICATION,
                        );
                        this.navigateToSpecificPageUseCase.execute(
                            ROUTES_LIST[10].fullUrl,
                        );
                        return;
                    }

                    this.messageService.add(
                        getMessageObject(
                            'error',
                            'Fehler beim Löschen der Tracklist',
                        ),
                    );
                },
            });
    }

    ngOnDestroy(): void {
        this.subscription?.unsubscribe();
        this.createSubscription?.unsubscribe();
        this.updateSubscription?.unsubscribe();
        this.deleteSubscription?.unsubscribe();
        if (this.dialogRef) {
            this.dialogRef.destroy();
        }
    }

    public loadData = (movieID: string | null) => {
        this.serverNotAvailablePage = false;
        this.isLoading = true;
        this.movieId = movieID;
        this.recommendations = null;
        this.apiRecommendations = null;
        this.currentTab = TABLIST[0];

        if (!this.movieId) {
            this.hasError = true;
            return;
        }

        if (!this.validateMediaURLUseCase.execute(this.movieId)) {
            this.isInvalidID = true;
            return;
        }

        this.filmData$ = this.getFilmDetailsUseCase.execute(this.movieId);

        if (!this.filmData$) {
            this.hasError = true;
            return;
        }

        this.subscription = this.filmData$.subscribe({
            next: (res: MediaResponse) => {
                this.titleService.setTitle(
                    `${res.media.name} - Glotzenheft`,
                );

                this.trackListForm = this.formBuilder.group({
                    trackListName: [res.media.name, Validators.required],
                });

                if (
                    this.movieId?.includes(MEDIA_ID_NOT_EXISTS) &&
                    res.media.id
                ) {
                    // replacing the url with "media_id" if necessary
                    this.location.replaceState(`/${MEDIA_URLS.movieUrl}/${res.media.id}`);
                }

                if (res.media.firstAirDate) {
                    this.movieAirDate = res.media.firstAirDate;
                }

                this.isLoading = false;
            },
            error: (err) => {
                if (err.status === 401) {
                    this.logoutOfAccountUseCase.execute();
                    this.messageService.add(ERR_OBJECT_INVALID_AUTHENTICATION);
                    this.navigateToSpecificPageUseCase.execute(
                        ROUTES_LIST[10].fullUrl,
                    );
                    return;
                } else if (err.status === 0) {
                    this.serverNotAvailablePage = true;
                }

                this.hasError = true;
                this.isLoading = false;
            },
        });
    };

    // dialog
    public setVisibilityStatus = (status: number) => {
        this.visibilityStatus = status;
    };

    public setSelectedTracklist = (tracklist: TracklistResponseDto) => {
        this.selectedTracklist = tracklist;
        this.visibilityStatus = 2;
    };

    public refreshPage = () => {
        this.setVisibilityStatus(0);
        this.loadData(this.movieId);
    };

    public onChangeTab = (newTab: string) => {
        this.currentTab = newTab;
    };
    public setAPIRecommendations = (recs: I_APIRecommendationResponse) => {
        this.apiRecommendations = recs;
    };
    public getDefaultTracklist = (tracklistName: string): TracklistResponseDto => {
        return {
            createdAt: '',
            updatedAt: null,
            id: 0,
            rating: null,
            status: TracklistStatusEnum.WATCHING,
            startDate: new Date().toISOString(),
            finishDate: null,
            tracklistName: tracklistName,
            comment: null,
            customAirDate: this.movieAirDate,
            language: null,
            subtitle: null,
            customPosterPath: null,
            media: {
                id: 0,
                type: MediaType.MOVIE,
                posterPath: '',
                createdAt: "",
                updatedAt: null
            },
            tracklistSeason: null,
            isRewatching: false,
            tags: [],
        };
    };

    public createNewTracklist = (
        event: I_TracklistFormOutput,
        mediaId: number,
    ) => {
        this.triggerTracklistCREATEMOVIESubjectUseCase.execute({
            tracklist_name: event.tracklistName,
            media_id: mediaId,
            tracklist_start_date: event.startDate,
            tracklist_finish_date: event.finishDate,
            tracklist_status: event.status,
            tracklist_rating: event.rating,
            is_rewatching: event.isRewatching,
            media_type: 'movie',
            comment: event.comment,
            custom_air_date: event.customAirDate,
            language: event.language,
            subtitle: event.subtitle,
            custom_poster_path: event.customPosterPath,
        });
    };

    public updateTracklist = (
        event: I_TracklistFormOutput,
        selectedTracklist: TracklistResponseDto,
    ) => {
        this.triggerTracklistUPDATESubjectUseCase.execute({
            tracklist_id: selectedTracklist.id,
            tracklist_status: event.status,
            tracklist_name: event.tracklistName,
            is_rewatching: event.isRewatching,
            tracklist_finish_date: event.finishDate,
            tracklist_start_date: event.startDate,
            tracklist_rating: event.rating,
            comment: event.comment,
            custom_air_date: event.customAirDate,
            language: event.language,
            subtitle: event.subtitle,
            custom_poster_path: event.customPosterPath,
        });
    };

    public deleteTracklist = (tracklistId: number) => {
        this.triggerTracklistDELETEsubjectUseCase.execute(tracklistId);
    };

    public cancelTracklist = () => {
        this.setVisibilityStatus(0);
    };

    public openTagSelectionDialog(tracklist: any) {
        const existingTagIds = tracklist.tags?.map((t: any) => t.id) || [];
        const ref = this.dialogService.open(TracklistTagSelectionDialogComponent, {
            header: 'Tags zu Trackliste hinzufügen',
            modal: true,
            width: '60vw',
            closable: true,
            contentStyle: { overflow: 'auto' },
            breakpoints: {
                '1200px': '75vw',
                '960px': '90vw'
            },
            data: { existingTagIds }
        });

        if (!ref) return;
        this.dialogRef = ref;
        ref.onClose.subscribe((selectedTags: any[]) => {
            if (selectedTags && selectedTags.length > 0) {
                const tagIds = selectedTags.map(t => t.id);
                const request$ = tagIds.length === 1
                    ? this.tracklistTagAssociationService.addTagToTracklist(tracklist.id, tagIds[0])
                    : this.tracklistTagAssociationService.addTagsToTracklist(tracklist.id, tagIds);

                request$.subscribe({
                    next: () => {
                        this.messageService.add(getMessageObject('success', 'Tags erfolgreich verknüpft'));
                        this.refreshPage();
                    },
                    error: () => this.messageService.add(getMessageObject('error', 'Fehler beim Verknüpfen der Tags'))
                });
            }
        });
    }

    public openTagUnlinkDialog(tracklist: any) {
        const tags = tracklist.tags || [];

        const ref = this.dialogService.open(TracklistTagUnlinkDialogComponent, {
            header: 'Tags von Trackliste entfernen',
            modal: true,
            width: '60vw',
            closable: true,
            contentStyle: { overflow: 'auto' },
            breakpoints: {
                '1200px': '75vw',
                '960px': '90vw'
            },
            data: { tags }
        });

        if (!ref) return;
        this.dialogRef = ref;
        ref.onClose.subscribe((selectedTags: any[]) => {
            if (selectedTags && selectedTags.length > 0) {
                const tagIds = selectedTags.map(t => t.id);
                const request$ = tagIds.length === 1
                    ? this.tracklistTagAssociationService.removeTagFromTracklist(tracklist.id, tagIds[0])
                    : this.tracklistTagAssociationService.removeTagsFromTracklist(tracklist.id, tagIds);

                request$.subscribe({
                    next: () => {
                        this.messageService.add(getMessageObject('success', 'Tags erfolgreich entfernt'));
                        this.refreshPage();
                    },
                    error: () => this.messageService.add(getMessageObject('error', 'Fehler beim Entfernen der Tags'))
                });
            }
        });
    }

    public openCreateTagDialog(tracklist: any) {
        if (!tracklist) return;
        const ref = this.dialogService.open(TracklistTagFormDialogComponent, {
            header: 'Neuen Tag erstellen',
            modal: true,
            width: '60vw',
            closable: true,
            contentStyle: { overflow: 'auto' },
            breakpoints: {
                '1200px': '75vw',
                '960px': '90vw'
            },
            data: { prefill: { tracklistId: tracklist.id } }
        });

        if (!ref) return;
        this.dialogRef = ref;
        ref.onClose.subscribe((newTag: any) => {
            if (newTag) {
                this.refreshPage();
            }
        });
    }

    public handleImageError() {
        this.isThumbnailLoading = false;
        this.imageError = true;
    }

    public getTextColorForBackground(hexcolor: string | undefined | null): string | null {
        if (!hexcolor) return null;

        let hex = hexcolor.replace('#', '');
        if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
        if (hex.length !== 6) return null;

        const r = parseInt(hex.substring(0, 2), 16);
        const g = parseInt(hex.substring(2, 4), 16);
        const b = parseInt(hex.substring(4, 6), 16);

        // YIQ-Formel zur Berechnung der wahrgenommenen Helligkeit
        const yiq = ((r * 299) + (g * 587) + (b * 114)) / 1000;

        return yiq >= 128 ? '#000000' : null;
    }
}
