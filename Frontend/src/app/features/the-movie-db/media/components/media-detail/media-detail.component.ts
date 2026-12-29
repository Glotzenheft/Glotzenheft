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

import { SeasonInfoComponent } from './season-info.component';
import { FeatureNoticeComponent } from '../../../../../shared/feature-notice.component';
import { FeatureAccess } from '../../../../../core/auth/feature-access';
import { ImageCoverComponent, ImageGuardDirective } from '../../../../../shared/image-guard';
import {
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    DOCUMENT,
    effect,
    ElementRef,
    inject,
    Input,
    OnChanges,
    PLATFORM_ID,
    signal,
    viewChild
} from '@angular/core';
import {MediaDetailService} from '../../services/media-detail.service';
import {MediaDetailStateService} from '../../services/media-detail-state.service';
import { WATCH_ACTIVITY_STATE_PROVIDERS } from '../../../activities/watch-activity/services/watch-activity-state.service';
import {MediaResponse} from '../../models/response/media-response.dto';
import {HttpErrorResponse} from '@angular/common/http';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {filter, startWith, Subscription} from 'rxjs';
import { TMDB_IMAGE_URLS } from '../../../../../core/constants/urls.constants';
import { MOBILE_NAVIGATION_MAX_WIDTH } from '../../../../../core/constants/breakpoints';
import {MEDIA_DETAILS_PATHS} from '../../../../../core/constants/paths.constants';
import {ActivatedRoute, NavigationEnd, Router, RouterOutlet} from '@angular/router';
import {Tab, TabList, Tabs} from '@openng/optimus-ui/tabs';
import {Tooltip} from '@openng/optimus-ui/tooltip';
import {Button} from '@openng/optimus-ui/button';
import {Image} from '@openng/optimus-ui/image';
import { Carousel } from '@openng/optimus-ui/carousel';
import {DecimalPipe, isPlatformBrowser, NgOptimizedImage} from '@angular/common';
import {MessageService, PrimeTemplate} from '@openng/optimus-ui/api';
import {ProgressSpinner} from '@openng/optimus-ui/progressspinner';
import {
    TMDB_ORIGINAL_IMAGE_PATH,
    TMDB_POSTER_PATH
} from '../../../../../shared/variables/tmdb-vars';
import {MediaType} from '../../models/enums/media-type.enum';
import {Panel} from '@openng/optimus-ui/panel';
import {TMDB_MAIN_ROUTE} from '../../../../../shared/variables/tmdb-route';
import {Tag} from '@openng/optimus-ui/tag';
import {LanguageNamePipe} from '../../../../../shared/pipes/language-name/language-name.pipe';
import {RuntimePipe} from '../../../../../shared/pipes/runtime/runtime.pipe';
import {TmdbStatusPipe} from '../../../../../shared/pipes/tmdb-status/tmdb-status.pipe';
import {DateFormattingPipe} from '../../../../../../pipes/date-formatting/date-formatting.pipe';
import {DollarCurrencyPipe} from '../../../../../shared/pipes/dollar-currency/dollar-currency.pipe';
import {
    DatetimeWithUnitFormattingPipe
} from '../../../../../shared/pipes/datetime-with-unit-formatting/datetime-with-unit-formatting.pipe';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-media-detail',
    host: {
        '[class.preview-active]': 'previewActive()',
        '(document:keydown.escape)': 'closePreview()',
        '(window:resize)': 'onPreviewResize()',
    },
    imports: [FeatureNoticeComponent, SeasonInfoComponent,
        ImageCoverComponent, ImageGuardDirective,
        RouterOutlet,
        Tab,
        TabList,
        Tabs,
        Tooltip,
        Button,
        Image,
        NgOptimizedImage,
        DecimalPipe,
        PrimeTemplate,
        ProgressSpinner,
        Panel,
        Tag,
        LanguageNamePipe,
        RuntimePipe,
        TmdbStatusPipe,
        DateFormattingPipe,
        DollarCurrencyPipe,
        Carousel,
        DatetimeWithUnitFormattingPipe
    ],
    providers: [MediaDetailStateService, WATCH_ACTIVITY_STATE_PROVIDERS],
    standalone: true,
    templateUrl: './media-detail.component.html',
    styleUrl: './media-detail.component.css'
})
export class MediaDetailComponent implements OnChanges{
    readonly access = inject(FeatureAccess);
    private mediaDetailService: MediaDetailService = inject(MediaDetailService);
    private router = inject(Router);
    private readonly destroyRef = inject(DestroyRef);
    private mediaSubscription?: Subscription;
    private route = inject(ActivatedRoute);
    private readonly document = inject(DOCUMENT);
    private readonly platformId = inject(PLATFORM_ID);
    private readonly messageService = inject(MessageService);
    protected readonly previewActive = signal(false);
    protected readonly gradientsVisible = signal(true);
    protected readonly filmLooks = [
        { name: 'Originalfarben', filter: 'none' },
        { name: 'Film noir', filter: 'grayscale(1) contrast(1.35) brightness(.92)' },
        { name: 'Vintage', filter: 'sepia(.55) saturate(1.35) contrast(.9)' },
        { name: 'Neon', filter: 'hue-rotate(285deg) saturate(1.9) contrast(1.15)' },
        { name: 'Goldene Stunde', filter: 'sepia(.4) saturate(1.7) hue-rotate(-14deg) brightness(1.12)' },
        { name: 'Blaue Stunde', filter: 'sepia(.65) hue-rotate(165deg) saturate(1.4) brightness(.78)' },
        { name: 'Technicolor', filter: 'saturate(2) contrast(1.22) brightness(1.04)' },
        { name: 'Stummfilm', filter: 'grayscale(1) sepia(.45) contrast(.82) brightness(1.12)' },
        { name: 'Matrix', filter: 'grayscale(1) sepia(1) hue-rotate(75deg) saturate(2.4) contrast(1.3) brightness(.8)' },
    ];
    protected readonly filmLook = signal(0);
    protected readonly showLookName = signal(false);
    private lookNameTimeout?: ReturnType<typeof setTimeout>;
    private copyResetTimeout?: ReturnType<typeof setTimeout>;

    protected readonly originalPosterPath = TMDB_ORIGINAL_IMAGE_PATH;
    protected readonly posterPath = TMDB_POSTER_PATH;
    protected readonly backdropPath = TMDB_ORIGINAL_IMAGE_PATH;
    protected readonly mobileBackdropPath = TMDB_IMAGE_URLS.w780PosterUrl;
    protected readonly tmdbMediaUrl: string = TMDB_MAIN_ROUTE;
    get recommendationsKey() {
        return this.mediaTypeUrlParam === MediaType.MOVIE ? 'media.movie_recommendations' : 'media.series_recommendations';
    }

    protected readonly mediaTypes = MediaType;
    protected readonly boxPages = ['info', 'meta'];
    protected readonly barPages = ['genres', 'links'];

    @Input() mediaId!: string;
    @Input({alias: 'mediaType'}) mediaTypeUrlParam!: string;


    public state = inject(MediaDetailStateService);

    readonly activeTab = signal<string>(MEDIA_DETAILS_PATHS.tracklists);
    paths = MEDIA_DETAILS_PATHS;

    showOriginalTitle = signal<boolean>(false);
    private readonly titleLine = viewChild<ElementRef<HTMLElement>>('titleLine');
    protected readonly titleExpandable = signal(false);
    protected readonly titleExpanded = signal(false);
    imageError = signal<boolean>(false);
    isThumbnailLoading = signal<boolean>(true);
    isTitleCopied = signal<boolean>(false);

    constructor() {
        this.router.events.pipe(
            filter(event => event instanceof NavigationEnd),
            startWith(null),
            takeUntilDestroyed(this.destroyRef),
        ).subscribe(() => {
            this.activeTab.set(this.route.snapshot.firstChild?.routeConfig?.path ?? MEDIA_DETAILS_PATHS.tracklists);
        });

        effect(onCleanup => {
            const line = this.titleLine()?.nativeElement;
            const slot = line?.parentElement;
            if (!line || !slot || !isPlatformBrowser(this.platformId)) return;

            // Measure the full single line independently of the chevron and expanded text.
            const observer = new ResizeObserver(() => {
                const clipped = line.getBoundingClientRect().width > slot.getBoundingClientRect().width;
                this.titleExpandable.set(clipped);
                if (!clipped) this.titleExpanded.set(false);
            });
            observer.observe(line);
            observer.observe(slot);
            onCleanup(() => observer.disconnect());
        });

        this.destroyRef.onDestroy(() => {
            clearTimeout(this.copyResetTimeout);
            clearTimeout(this.lookNameTimeout);
        });
    }

    protected selectFilmLook(index: number): void {
        this.filmLook.set(index);
        this.showLookName.set(true);
        clearTimeout(this.lookNameTimeout);
        this.lookNameTimeout = setTimeout(() => this.showLookName.set(false), 1500);
    }

    protected closePreview(): void {
        this.previewActive.set(false);
        this.gradientsVisible.set(true);
        this.filmLook.set(0);
        clearTimeout(this.lookNameTimeout);
        this.showLookName.set(false);
    }

    protected onPreviewResize(): void {
        if (this.previewActive() && window.matchMedia(`(max-width: ${MOBILE_NAVIGATION_MAX_WIDTH}px)`).matches) {
            this.closePreview();
        }
    }

    ngOnChanges(): void {
        this.loadMedia();
    }

    loadMedia(): void {
        this.mediaSubscription?.unsubscribe();
        this.closePreview();
        this.state.startLoading();
        this.imageError.set(false);
        this.isThumbnailLoading.set(true);
        this.showOriginalTitle.set(false);
        this.titleExpanded.set(false);
        this.titleExpandable.set(false);

        const id = Number(this.mediaId);
        if (
            !Number.isSafeInteger(id) ||
            id <= 0 ||
            (this.mediaTypeUrlParam !== MediaType.MOVIE && this.mediaTypeUrlParam !== MediaType.TV_SHOW)
        ) {
            this.state.setLoadError('Die Medienadresse ist ungültig.');
            return;
        }

        this.mediaSubscription = this.mediaDetailService
            .getMedia(this.mediaTypeUrlParam, id)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (media: MediaResponse) => this.state.setMedia(media),
                error: (error: unknown) => {
                    const message =
                        error instanceof HttpErrorResponse && error.status === 401
                            ? 'Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.'
                            : error instanceof HttpErrorResponse && error.status === 404
                              ? 'Das Medium wurde nicht gefunden.'
                              : 'Das Medium konnte nicht geladen werden. Bitte versuche es erneut.';
                    this.state.setLoadError(message);
                },
            });
    }

    onTabChange(newRoute: string | number | undefined): void {
        if (newRoute === undefined) return;
        const routeStr = newRoute.toString();
        void this.router.navigate([routeStr], { relativeTo: this.route });
    }

    toggleTitle(): void {
        this.showOriginalTitle.update(current => !current);
    }

    protected toggleTitleExpansion(): void {
        this.titleExpanded.update(expanded => !expanded);
    }

    protected selectMetadataValue(event: MouseEvent): void {
        if (event.target instanceof HTMLSpanElement) {
            this.document.getSelection()?.selectAllChildren(event.target);
        }
    }

    async copyTitle(title: string | null | undefined): Promise<void> {
        const text = title?.trim();
        if (!text || !isPlatformBrowser(this.platformId)) {
            return;
        }

        const success = await this.writeToClipboard(text);

        if (success) {
            this.isTitleCopied.set(true);
            clearTimeout(this.copyResetTimeout);
            this.copyResetTimeout = setTimeout(() => this.isTitleCopied.set(false), 2000);
            this.messageService.add({ severity: 'success', summary: 'Kopiert', detail: `"${text}" wurde in die Zwischenablage kopiert.` });
        } else {
            this.messageService.add({ severity: 'error', summary: 'Fehler', detail: 'Der Titel konnte nicht in die Zwischenablage kopiert werden.' });
        }
    }

    private async writeToClipboard(text: string): Promise<boolean> {
        const clipboard = this.document.defaultView?.navigator?.clipboard;
        if (clipboard?.writeText && this.document.defaultView?.isSecureContext) {
            try {
                await clipboard.writeText(text);
                return true;
            } catch {}
        }
        return this.legacyCopyToClipboard(text);
    }

    private legacyCopyToClipboard(text: string): boolean {
        const textarea = this.document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.top = '0';
        textarea.style.left = '0';
        textarea.style.opacity = '0';
        textarea.style.pointerEvents = 'none';
        this.document.body.appendChild(textarea);

        const activeElement = this.document.activeElement as HTMLElement | null;
        textarea.focus();
        textarea.select();
        textarea.setSelectionRange(0, text.length);

        let success = false;
        try {
            success = this.document.execCommand('copy');
        } catch {
            success = false;
        } finally {
            this.document.body.removeChild(textarea);
            activeElement?.focus();
        }

        return success;
    }

    // Glotzenheft's own scale for the TMDB popularity score.
    protected getPopularityLabel(popularity: number): string {
        if (popularity >= 1000) return 'Trendspitze';
        if (popularity >= 500) return 'Im Trend';
        if (popularity >= 250) return 'Heiß begehrt';
        if (popularity >= 100) return 'Sehr beliebt';
        if (popularity >= 60) return 'Hoch im Kurs';
        if (popularity >= 30) return 'Beliebt';
        if (popularity >= 15) return 'Gut bekannt';
        if (popularity >= 5) return 'Eher unbekannt';
        if (popularity >= 1) return 'Unter dem Radar';
        return 'Kaum beachtet';
    }

    public handleImageError() {
        this.isThumbnailLoading.set(false);
        this.imageError.set(true);
    }
}
