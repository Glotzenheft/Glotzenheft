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

import { HttpTestingController } from '@angular/common/http/testing';
import { DialogService, DynamicDialogRef } from '@openng/optimus-ui/dynamicdialog';
import { vi } from 'vitest';
import { page } from 'vitest/browser';
import { provideAppTesting } from '../../../../../../../testing/app-test-providers';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TracklistTagDetailComponent } from './tracklist-tag-detail.component';

describe('TracklistTagDetailComponent', () => {
  let component: TracklistTagDetailComponent;
  let fixture: ComponentFixture<TracklistTagDetailComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: provideAppTesting(),
      imports: [TracklistTagDetailComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(TracklistTagDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it.each([320, 375, 480, 768, 1024, 1280])('keeps both donuts inside the chart area at %i px', async (width) => {
    await page.viewport(width, 850);
    const host: HTMLElement = fixture.nativeElement;
    host.style.display = 'block';
    host.style.width = width - (width >= 1024 ? 240 : 48) + 'px';
    component.tagId = '7';
    component.ngOnChanges();
    TestBed.inject(HttpTestingController).expectOne('/api/tags/7/tracklists').flush({
      id: 7, tagName: 'Serien', tracklists: [{ id: 1, tracklistRating: 8, tracklistStatus: 'completed' }],
    });
    fixture.detectChanges();
    await fixture.whenStable();
    const area = host.querySelector('.tracklist-tag-detail-charts')!.getBoundingClientRect();
    const charts = Array.from(host.querySelectorAll('canvas'), chart => chart.getBoundingClientRect());
    expect(charts).toHaveLength(2);
    for (const chart of charts) {
      expect(chart.width).toBeGreaterThan(150);
      expect(Math.abs(chart.height - chart.width)).toBeLessThan(2);
      expect(chart.left).toBeGreaterThanOrEqual(area.left - 1);
      expect(chart.right).toBeLessThanOrEqual(area.right + 1);
      expect(chart.bottom).toBeLessThanOrEqual(area.bottom + 1);
    }
    expect(charts[1].left >= charts[0].right || charts[1].top >= charts[0].bottom).toBe(true);
    const tabs = host.querySelector('p-tabs')!.getBoundingClientRect();
    expect(tabs.top).toBeGreaterThan(area.bottom);
  });

  it('saves both sets of IDs and reloads the tag once', () => {
    const http = TestBed.inject(HttpTestingController);
    component.tagId = '7';
    component.ngOnChanges();
    const url = '/api/tags/7/tracklists';
    http.expectOne(url).flush({ id: 7, tracklists: [{ id: 1 }] });
    const ref = new DynamicDialogRef();
    const dialogs = fixture.debugElement.injector.get(DialogService);
    vi.spyOn(dialogs, 'open').mockReturnValue(ref);
    component.manageTracklists();
    ref.close({ added: [2, 3], removed: [1] });
    const add = http.expectOne({ method: 'POST', url });
    expect(add.request.body).toEqual({ tracklist_ids: [2, 3] });
    add.flush(null);
    const remove = http.expectOne({ method: 'DELETE', url });
    expect(remove.request.body).toEqual({ tracklist_ids: [1] });
    remove.flush(null);
    http.expectOne({ method: 'GET', url }).flush({ id: 7, tracklists: [{ id: 2 }, { id: 3 }] });
    expect(component.totalTracklists()).toBe(2);
    expect(component.savingTracklists()).toBe(false);
    http.verify();
  });
});
