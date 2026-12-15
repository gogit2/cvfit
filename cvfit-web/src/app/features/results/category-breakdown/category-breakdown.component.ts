import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { CategoryScore, ScoreCategory } from '../../../core/api.models';

export const CATEGORY_LABELS: Record<ScoreCategory, string> = {
  SKILLS: 'Skills',
  EXPERIENCE: 'Experience',
  EDUCATION: 'Education',
  KEYWORDS: 'Keywords',
};

/** Presentation-only score bands (003 data-model ScoreBand). */
export type ScoreBand = 'LOW' | 'MEDIUM' | 'HIGH' | 'NOT_ASSESSED';
export const BAND_LABELS: Record<ScoreBand, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  NOT_ASSESSED: 'Not assessed',
};

/** Low < 50, Medium 50–74, High ≥ 75; null/undefined → not assessed. */
export function bandFor(score: number | null | undefined): ScoreBand {
  if (score === null || score === undefined) return 'NOT_ASSESSED';
  if (score >= 75) return 'HIGH';
  if (score >= 50) return 'MEDIUM';
  return 'LOW';
}

@Component({
  selector: 'app-category-breakdown',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="breakdown-title">
      <h3 id="breakdown-title" class="title">Score breakdown</h3>
      <ul class="categories">
        @for (c of categories(); track c.category) {
          <li class="category" [attr.data-category]="c.category">
            <div class="head">
              <span class="name" [id]="'cat-' + c.category">{{ label(c) }}</span>
              <span class="weight">Weight {{ weightPercent(c) }}%</span>
              @if (isAssessed(c)) {
                <span class="value">
                  <span class="band-label" [class]="'band-label band-' + band(c).toLowerCase()">{{ bandLabel(c) }}</span>
                  {{ c.score }}/100
                </span>
              } @else {
                <span class="value not-assessed">Not assessed</span>
              }
            </div>
            @if (isAssessed(c)) {
              <div
                class="bar"
                role="progressbar"
                [attr.data-testid]="'category-bar-' + c.category"
                [class]="'bar band-' + band(c).toLowerCase()"
                aria-valuemin="0"
                aria-valuemax="100"
                [attr.aria-valuenow]="c.score"
                [attr.aria-labelledby]="'cat-' + c.category"
                [attr.aria-valuetext]="c.score + ' out of 100, ' + bandLabel(c)"
              >
                <span class="fill" [style.width.%]="clamp(c.score)"></span>
              </div>
            }
            @if (c.reasons.length) {
              <ul class="reasons">
                @for (r of c.reasons; track $index) {
                  <li>{{ r }}</li>
                }
              </ul>
            }
          </li>
        }
      </ul>
    </section>
  `,
  styles: `
    .title { font: var(--mat-sys-title-medium); margin: 0 0 var(--cv-space-3); }
    .categories { list-style: none; padding: 0; margin: 0; display: grid; gap: var(--cv-space-5); }
    .head { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--cv-space-1) var(--cv-space-3); margin-bottom: var(--cv-space-2); }
    .name { font: var(--mat-sys-title-small); }
    .weight { font: var(--mat-sys-body-small); color: var(--mat-sys-on-surface-variant); }
    .value { margin-left: auto; font-weight: 600; display: inline-flex; align-items: baseline; gap: var(--cv-space-2); }
    .not-assessed { font-weight: 500; color: var(--mat-sys-on-surface-variant); font-style: italic; }
    .band-label { font: var(--mat-sys-label-large); }
    .band-label.band-low { color: var(--cv-band-low); }
    .band-label.band-medium { color: var(--cv-band-medium); }
    .band-label.band-high { color: var(--cv-band-high); }
    .bar {
      height: 10px; border-radius: 999px; overflow: hidden;
      background: var(--mat-sys-surface-container-highest);
    }
    .fill {
      display: block; height: 100%; border-radius: inherit;
      transform-origin: left center;
      animation: cv-bar-grow 1.2s cubic-bezier(0.2, 0.8, 0.2, 1);
    }
    .band-low .fill { background: var(--cv-band-low); }
    .band-medium .fill { background: var(--cv-band-medium); }
    .band-high .fill { background: var(--cv-band-high); }
    @keyframes cv-bar-grow { from { transform: scaleX(0); } }
    @media (prefers-reduced-motion: reduce) { .fill { animation: none; } }
    .reasons { margin: var(--cv-space-2) 0 0; padding-left: 20px; }
    .reasons li { margin-bottom: var(--cv-space-1); overflow-wrap: anywhere; }
  `,
})
export class CategoryBreakdownComponent {
  readonly categories = input.required<CategoryScore[]>();

  protected label(c: CategoryScore): string {
    return CATEGORY_LABELS[c.category] ?? c.category;
  }

  protected isAssessed(c: CategoryScore): boolean {
    return c.assessed && c.score !== null && c.score !== undefined;
  }

  protected band(c: CategoryScore): ScoreBand {
    return this.isAssessed(c) ? bandFor(c.score) : 'NOT_ASSESSED';
  }

  protected bandLabel(c: CategoryScore): string {
    return BAND_LABELS[this.band(c)];
  }

  protected clamp(score: number | null | undefined): number {
    return Math.max(0, Math.min(100, score ?? 0));
  }

  /** Contract weights are fractions (0.4/0.3/0.1/0.2); tolerate percentages too. */
  protected weightPercent(c: CategoryScore): number {
    return Math.round(c.weight <= 1 ? c.weight * 100 : c.weight);
  }
}
