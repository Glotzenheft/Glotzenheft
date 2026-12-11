import { ChangeDetectionStrategy, Component, ElementRef, viewChild, inject, input } from '@angular/core';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { UC_NavigateToMultiSearch } from '../../../core/use-cases/navigation/navigate-to-multi-search.use-case';
import { UC_UpdateSearchTerm } from '../../../core/use-cases/search/update-search-term.use-case';

@Component({
    selector: 'app-global-media-search',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [InputTextModule],
    providers: [UC_UpdateSearchTerm, UC_NavigateToMultiSearch],
    templateUrl: './global-media-search.component.html',
    styleUrl: './global-media-search.component.css',
})
export class GlobalMediaSearchComponent {
    readonly dismissKeyboardOnSubmit = input(false);
    private readonly updateSearchTerm = inject(UC_UpdateSearchTerm);
    private readonly navigateToResults = inject(UC_NavigateToMultiSearch);
    private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('query');

    focus(): void {
        this.field().nativeElement.focus({ preventScroll: true });
    }

    protected submit(event: Event, query: string): void {
        event.preventDefault();
        if (this.dismissKeyboardOnSubmit()) this.field().nativeElement.blur();
        this.updateSearchTerm.execute(query);
        this.navigateToResults.execute();
    }
}
