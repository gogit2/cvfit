import { ChangeDetectionStrategy, Component, computed, effect, input, signal } from '@angular/core';

/** Ring geometry (viewBox 0 0 120 120). */
export const GAUGE_RADIUS = 52;
export const GAUGE_CIRCUMFERENCE = 2 * Math.PI * GAUGE_RADIUS;
/** Animation length; FR-011 allows at most 1.5 s. */
export const GAUGE_DURATION_MS = 1200;

/** True when the device asks for reduced motion, or when motion cannot be detected. */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Circular overall-score gauge (research R5): SVG ring whose stroke animates from 0 to the score
 * (CSS, ≤ 1.2 s) while the number counts up (requestAnimationFrame). With reduced motion both
 * appear at their final values. Exposed to assistive technology as one image with a text label.
 */
@Component({
  selector: 'app-score-gauge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="gauge-row">
      <div
        class="gauge"
        role="img"
        data-testid="score-gauge"
        [attr.aria-label]="'Overall match ' + clamped() + ' out of 100'"
      >
        <svg viewBox="0 0 120 120" aria-hidden="true" focusable="false">
          <defs>
            <linearGradient id="cv-gauge-gradient" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" class="stop-1" />
              <stop offset="100%" class="stop-2" />
            </linearGradient>
          </defs>
          <circle class="track" cx="60" cy="60" [attr.r]="radius" />
          <circle
            class="value"
            [class.animate]="animate"
            cx="60"
            cy="60"
            [attr.r]="radius"
            [attr.stroke-dasharray]="circumference"
            [style.stroke-dashoffset]="offset()"
            [style.--cv-gauge-circumference]="circumference"
            transform="rotate(-90 60 60)"
          />
        </svg>
        <span class="center" aria-hidden="true">
          <span class="number">{{ displayed() }}</span><span class="out-of">/100</span>
        </span>
      </div>
      @if (capApplied()) {
        <div class="cap-slot">
          <ng-content />
        </div>
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    .gauge-row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--cv-space-4); }
    .gauge { position: relative; width: 148px; height: 148px; flex: none; }
    svg { width: 100%; height: 100%; display: block; }
    circle { fill: none; stroke-width: 10; }
    .track { stroke: color-mix(in srgb, var(--cv-lavender) 45%, var(--mat-sys-surface-container-highest)); }
    .value { stroke: url(#cv-gauge-gradient); stroke-linecap: round; }
    .stop-1 { stop-color: var(--cv-gauge-1); }
    .stop-2 { stop-color: var(--cv-gauge-2); }
    .value.animate { animation: cv-gauge-fill ${GAUGE_DURATION_MS}ms cubic-bezier(0.2, 0.8, 0.2, 1); }
    @keyframes cv-gauge-fill {
      from { stroke-dashoffset: var(--cv-gauge-circumference); }
    }
    .center {
      position: absolute; inset: 0; display: flex; align-items: baseline; justify-content: center;
      padding-top: 50px;
    }
    .number { font: var(--mat-sys-display-small); font-weight: 700; line-height: 1; font-variant-numeric: tabular-nums; }
    .out-of { font: var(--mat-sys-body-medium); color: var(--mat-sys-on-surface-variant); margin-left: 2px; }
    .cap-slot { flex: 1 1 220px; min-width: 0; }
    @media (prefers-reduced-motion: reduce) {
      .value.animate { animation: none; }
    }
  `,
})
export class ScoreGaugeComponent {
  readonly score = input.required<number>();
  /** Shows the projected cap notice next to the gauge. */
  readonly capApplied = input(false);

  protected readonly radius = GAUGE_RADIUS;
  protected readonly circumference = GAUGE_CIRCUMFERENCE;
  protected readonly animate = !prefersReducedMotion();

  readonly clamped = computed(() => Math.max(0, Math.min(100, Math.round(this.score() ?? 0))));
  protected readonly offset = computed(() => GAUGE_CIRCUMFERENCE * (1 - this.clamped() / 100));
  readonly displayed = signal(0);

  constructor() {
    effect((onCleanup) => {
      const target = this.clamped();
      if (!this.animate || typeof requestAnimationFrame !== 'function') {
        this.displayed.set(target);
        return;
      }
      const start = performance.now();
      let frame = 0;
      const tick = (now: number) => {
        const t = Math.min(1, Math.max(0, (now - start) / GAUGE_DURATION_MS));
        const eased = 1 - Math.pow(1 - t, 3);
        this.displayed.set(Math.round(target * eased));
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      this.displayed.set(0);
      frame = requestAnimationFrame(tick);
      onCleanup(() => cancelAnimationFrame(frame));
    });
  }
}
