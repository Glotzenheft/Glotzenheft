import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { Router } from '@angular/router';
import { GlobalMediaSearchComponent } from './global-media-search.component';

describe('GlobalMediaSearchComponent', () => {
    for (const mobile of [true, false]) {
        it(`submits the query and ${mobile ? 'dismisses mobile input' : 'retains desktop focus'}`, () => {
            const navigate = vi.fn();
            TestBed.configureTestingModule({ providers: [{ provide: Router, useValue: { navigate } }] });
            const fixture = TestBed.createComponent(GlobalMediaSearchComponent);
            fixture.componentRef.setInput('dismissKeyboardOnSubmit', mobile);
            fixture.detectChanges();
            const field: HTMLInputElement = fixture.nativeElement.querySelector('input');
            field.value = '   ';
            field.form!.requestSubmit();
            expect(navigate).not.toHaveBeenCalled();
            field.value = ' Solaris ';
            fixture.componentInstance.focus();
            expect(document.activeElement).toBe(field);
            field.form!.requestSubmit();

            expect(navigate).toHaveBeenCalledWith(['/media/multi-search'], { queryParams: { q: 'Solaris' } });
            expect(navigate).toHaveBeenCalledOnce();
            expect(field.value).toBe(' Solaris ');
            expect(document.activeElement === field).toBe(!mobile);
        });
    }
});
