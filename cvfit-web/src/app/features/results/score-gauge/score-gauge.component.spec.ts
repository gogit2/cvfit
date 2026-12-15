import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { axe } from 'jest-axe';

import { GAUGE_CIRCUMFERENCE, GAUGE_DURATION_MS, ScoreGaugeComponent } from './score-gauge.component';

@Component({
  imports: [ScoreGaugeComponent],
  template: `
    <app-score-gauge [score]="score()" [capApplied]="cap()">
      <p class="cap-note">Score capped at 75.</p>
    </app-score-gauge>
  `,
})
class HostComponent {
  readonly score = signal(84);
  readonly cap = signal(false);
}

function stubMatchMedia(reduce: boolean): void {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: reduce && query.includes('reduce'),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      onchange: null,
      dispatchEvent: () => false,
    }),
  });
}

describe('ScoreGaugeComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let el: HTMLElement;
  const original = window.matchMedia;

  const gauge = () => el.querySelector<HTMLElement>('[data-testid="score-gauge"]')!;
  const number = () => el.querySelector('.number')!.textContent!.trim();
  const valueCircle = () => el.querySelector<SVGCircleElement>('circle.value')!;

  async function create(): Promise<void> {
    fixture = TestBed.createComponent(HostComponent);
    el = fixture.nativeElement;
    await fixture.whenStable();
  }

  afterEach(() => {
    jest.useRealTimers();
    Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: original });
  });

  it('exposes the score as an image with a text label', async () => {
    stubMatchMedia(true);
    await create();
    expect(gauge().getAttribute('role')).toBe('img');
    expect(gauge().getAttribute('aria-label')).toBe('Overall match 84 out of 100');
    expect(number()).toBe('84');
  });

  it('sets the ring offset proportional to the score', async () => {
    stubMatchMedia(true);
    await create();
    const expected = GAUGE_CIRCUMFERENCE * (1 - 0.84);
    expect(parseFloat(valueCircle().style.strokeDashoffset)).toBeCloseTo(expected, 3);
    fixture.componentInstance.score.set(25);
    await fixture.whenStable();
    expect(parseFloat(valueCircle().style.strokeDashoffset)).toBeCloseTo(GAUGE_CIRCUMFERENCE * 0.75, 3);
  });

  it('shows the final value immediately and does not animate under reduced motion', async () => {
    stubMatchMedia(true);
    await create();
    expect(number()).toBe('84');
    expect(valueCircle().classList).not.toContain('animate');
  });

  it('counts up to the score within the animation duration when motion is allowed', async () => {
    stubMatchMedia(false);
    jest.useFakeTimers();
    fixture = TestBed.createComponent(HostComponent);
    el = fixture.nativeElement;
    fixture.detectChanges();
    expect(valueCircle().classList).toContain('animate');
    expect(Number(number())).toBeLessThan(84);
    jest.advanceTimersByTime(GAUGE_DURATION_MS + 100);
    fixture.detectChanges();
    expect(number()).toBe('84');
    expect(GAUGE_DURATION_MS).toBeLessThanOrEqual(1500);
  });

  it('shows the cap notice slot only when capApplied', async () => {
    stubMatchMedia(true);
    await create();
    expect(el.querySelector('.cap-note')).toBeNull();
    fixture.componentInstance.cap.set(true);
    await fixture.whenStable();
    expect(el.querySelector('.cap-slot .cap-note')!.textContent).toContain('Score capped at 75.');
  });

  it('has no axe violations', async () => {
    stubMatchMedia(true);
    await create();
    fixture.componentInstance.cap.set(true);
    await fixture.whenStable();
    expect(await axe(el)).toHaveNoViolations();
  });
});
