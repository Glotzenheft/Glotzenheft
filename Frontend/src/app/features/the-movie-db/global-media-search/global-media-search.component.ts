import { ChangeDetectionStrategy, Component, ElementRef, viewChild, inject, input } from '@angular/core';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { Router } from '@angular/router';
import { MEDIA_SEARCH_URL } from '../../../core/constants/urls.constants';

@Component({
    selector: 'app-global-media-search',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [InputTextModule],
    templateUrl: './global-media-search.component.html',
    styleUrl: './global-media-search.component.css',
})
export class GlobalMediaSearchComponent {
    readonly dismissKeyboardOnSubmit = input(false);
    private readonly router = inject(Router);
    private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('query');

    focus(): void {
        this.field().nativeElement.focus({ preventScroll: true });
    }

    protected submit(event: Event, query: string): void {
        event.preventDefault();
        const q = query.trim();
        if (!q) return;
        if (this.dismissKeyboardOnSubmit()) this.field().nativeElement.blur();
        void this.router.navigate(['/' + MEDIA_SEARCH_URL], { queryParams: { q } });
    }
}
