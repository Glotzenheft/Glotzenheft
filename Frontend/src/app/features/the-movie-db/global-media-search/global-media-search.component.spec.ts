import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { UC_NavigateToMultiSearch } from '../../../core/use-cases/navigation/navigate-to-multi-search.use-case';
import { UC_UpdateSearchTerm } from '../../../core/use-cases/search/update-search-term.use-case';
import { GlobalMediaSearchComponent } from './global-media-search.component';

describe('GlobalMediaSearchComponent', () => {
    for (const mobile of [true, false]) {
        it(`submits the query and ${mobile ? 'dismisses mobile input' : 'retains desktop focus'}`, () => {
            const update = vi.fn();
            const navigate = vi.fn();
            TestBed.overrideComponent(GlobalMediaSearchComponent, {
                set: { providers: [
                    { provide: UC_UpdateSearchTerm, useValue: { execute: update } },
                    { provide: UC_NavigateToMultiSearch, useValue: { execute: navigate } },
                ] },
            });
            const fixture = TestBed.createComponent(GlobalMediaSearchComponent);
            fixture.componentRef.setInput('dismissKeyboardOnSubmit', mobile);
            fixture.detectChanges();
            const field: HTMLInputElement = fixture.nativeElement.querySelector('input');
            field.value = 'Solaris';
            fixture.componentInstance.focus();
            expect(document.activeElement).toBe(field);
            field.form!.requestSubmit();

            expect(update).toHaveBeenCalledWith('Solaris');
            expect(navigate).toHaveBeenCalledOnce();
            expect(field.value).toBe('Solaris');
            expect(document.activeElement === field).toBe(!mobile);
        });
    }
});
