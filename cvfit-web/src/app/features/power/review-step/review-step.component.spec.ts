import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { ApiService } from '../../../core/api.service';
import { PowerApiService } from '../../../core/power/power-api.service';
import { PowerStore } from '../../../core/power/power.store';
import { makeOptions } from '../../../testing/fixtures';
import { POWER_ALL_ACCEPTED_TEX, POWER_ORIGINAL_TEX, POWER_RESULT } from '../../../testing/power-fixtures';
import { PowerReviewStepComponent } from './review-step.component';

describe('PowerReviewStepComponent', () => {
  let fixture: ComponentFixture<PowerReviewStepComponent>;
  let el: HTMLElement;
  let store: PowerStore;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PowerReviewStepComponent],
      providers: [
        { provide: ApiService, useValue: { getOptions: () => of(makeOptions()) } },
        { provide: PowerApiService, useValue: { tailor: () => of(POWER_RESULT) } },
      ],
    }).compileComponents();
    store = TestBed.inject(PowerStore);
    store.loadOptions();
    store.setTexFile(new File(['x'], 'jane.tex'));
    store.setJobDescription('job');
    store.setConsent(true);
    store.run();
    fixture = TestBed.createComponent(PowerReviewStepComponent);
    el = fixture.nativeElement;
    await fixture.whenStable();
  });

  it('shows the summary and notes', () => {
    expect(el.querySelector('[data-testid="power-kept"]')!.textContent).toContain('4 / 4');
    expect(el.querySelector('[data-testid="power-addressed"]')!.textContent).toContain('5 → 5');
    expect(el.textContent!.replace(/\s+/g, ' ')).toMatch(/1 ?gap your CV/);
  });

  it('downloads the tailored file built in the browser', async () => {
    const created: Blob[] = [];
    (URL as unknown as { createObjectURL: (b: Blob) => string }).createObjectURL = (b: Blob) => {
      created.push(b);
      return 'blob:x';
    };
    (URL as unknown as { revokeObjectURL: () => void }).revokeObjectURL = () => undefined;
    const clicks: string[] = [];
    jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicks.push(this.download);
    });

    el.querySelector<HTMLButtonElement>('[data-testid="power-download"]')!.click();
    expect(clicks).toEqual(['jane-powered.tex']);
    expect(await created[0].text()).toBe(store.texOutput());

    store.setAllAccepted(false);
    await fixture.whenStable();
    el.querySelector<HTMLButtonElement>('[data-testid="power-download"]')!.click();
    expect(await created[1].text()).toBe(POWER_ORIGINAL_TEX);
    expect(el.querySelector('[data-testid="power-kept"]')!.textContent).toContain('0 / 4');
  });

  describe('change review (US2)', () => {
    const card = (id: string) => el.querySelector<HTMLElement>(`[data-testid="power-change-${id}"]`)!;
    const toggle = (id: string) =>
      el.querySelector<HTMLButtonElement>(`[data-testid="power-toggle-${id}"] button[role="switch"]`)!;

    it('shows one card per change with diff, requirement text, evidence and reason', () => {
      expect(el.querySelectorAll('.changes > li').length).toBe(4);
      const c1 = card('C1');
      expect(c1.querySelector('.chip.type')!.textContent).toContain('Reworded');
      expect(c1.querySelector('ins')!.textContent!.trim()).toBe('backend');
      expect(c1.querySelector('del')).toBeNull();
      expect(c1.querySelector('.diff')!.textContent).toContain('50%');
      expect(c1.querySelector('.chip.req')!.textContent).toContain('5+ years of backend development');
      expect(c1.querySelector('blockquote')!.textContent).toContain('Developed payment services');
      expect(c1.querySelector('.reason')!.textContent).toContain("job's wording");
      expect(card('C2').querySelector('.chip.type')!.textContent).toContain('Surfaced');
    });

    it('shows the old and new bullet order for a reorder', () => {
      const lists = card('C4').querySelectorAll('ol');
      expect(lists.length).toBe(2);
      const before = [...lists[0].querySelectorAll('li')].map((li) => li.textContent!.trim());
      const after = [...lists[1].querySelectorAll('li')].map((li) => li.textContent!.trim());
      expect(after).toEqual([before[0], before[2], before[1]]);
      expect(before.every((t) => !t.includes('\\'))).toBe(true);
    });

    it('rejecting a change updates the file and the summary', async () => {
      const surfaced = 'PostgreSQL, Docker, Git';
      expect(store.texOutput()).toContain(surfaced);
      toggle('C2').click();
      await fixture.whenStable();
      expect(store.accepted().get('C2')).toBe(false);
      expect(store.texOutput()).not.toContain(surfaced);
      expect(store.texOutput()).toContain('backend payment services');
      expect(el.querySelector('[data-testid="power-kept"]')!.textContent).toContain('3 / 4');
      expect(card('C2').classList).toContain('rejected');
      expect(store.coverageAfter().get('R3')).toBe('PARTIAL');

      toggle('C2').click();
      await fixture.whenStable();
      expect(store.texOutput()).toContain(surfaced);
    });

    it('reject all gives back the original file; accept all restores every change', async () => {
      el.querySelector<HTMLButtonElement>('[data-testid="power-reject-all"]')!.click();
      await fixture.whenStable();
      expect(store.texOutput()).toBe(POWER_ORIGINAL_TEX);
      expect(el.querySelector('[data-testid="power-kept"]')!.textContent).toContain('0 / 4');

      el.querySelector<HTMLButtonElement>('[data-testid="power-accept-all"]')!.click();
      await fixture.whenStable();
      expect(store.texOutput()).toBe(POWER_ALL_ACCEPTED_TEX);
    });

    it('lists gaps with the suggestion', () => {
      const gaps = el.querySelector('[data-testid="power-gaps"]')!;
      expect(gaps.querySelectorAll('li').length).toBe(1);
      expect(gaps.textContent).toContain('Kafka');
      expect(gaps.textContent).toContain('state it explicitly');
    });

    it('is accessible: labelled toggles and auto direction on user text', () => {
      const sw = toggle('C1');
      expect(sw.getAttribute('aria-checked')).toBe('true');
      const label = el.querySelector('[data-testid="power-toggle-C1"]')!.getAttribute('aria-label')
        ?? sw.getAttribute('aria-label');
      expect(label).toContain('C1');
      expect(card('C1').querySelector('.diff')!.getAttribute('dir')).toBe('auto');
      expect(card('C1').querySelector('blockquote')!.getAttribute('dir')).toBe('auto');
    });
  });
});
