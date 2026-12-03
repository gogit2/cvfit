import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

import { ScoreGaugeComponent } from '../score-gauge/score-gauge.component';

@Component({
  selector: 'app-score-summary',
  imports: [MatIconModule, ScoreGaugeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="score-summary" aria-labelledby="overall-title">
      <div class="head">
        <h3 id="overall-title" class="title">Overall match</h3>
        @if (optionName()) {
          <p class="analyzed-with" data-testid="analyzed-with">Analyzed with {{ optionName() }}</p>
        }
      </div>
      <app-score-gauge [score]="clamped()" [capApplied]="capApplied()">
        <div class="cap-notice" role="note">
          <mat-icon aria-hidden="true">info</mat-icon>
          <p>
            <strong>Score capped at 75.</strong>
            {{ capReason() || 'A must-have requirement is missing from your CV.' }}
          </p>
        </div>
      </app-score-gauge>
      <p class="band">{{ band() }}</p>
      @if (unverified() > 0) {
        <div class="unverified-notice" role="note" data-testid="unverified-citations">
          <mat-icon aria-hidden="true">warning</mat-icon>
          <p>{{ unverifiedText() }}</p>
        </div>
      }
    </section>
  `,
  styles: `
    .head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--cv-space-2); margin-bottom: var(--cv-space-4); }
    .title { font: var(--mat-sys-title-medium); margin: 0; }
    .analyzed-with {
      margin: 0; padding: var(--cv-space-1) var(--cv-space-3); border-radius: 999px;
      font: var(--mat-sys-label-large);
      background: var(--mat-sys-secondary-container); color: var(--mat-sys-on-secondary-container);
    }
    .band { font: var(--mat-sys-title-small); margin: var(--cv-space-3) 0 0; }
    .unverified-notice, .cap-notice {
      display: flex; gap: var(--cv-space-2); align-items: flex-start; padding: var(--cv-space-3);
      border-radius: var(--cv-radius-control);
      p { margin: 0; overflow-wrap: anywhere; }
      mat-icon { flex: none; }
    }
    .unverified-notice {
      margin-top: var(--cv-space-4);
      background: var(--mat-sys-error-container); color: var(--mat-sys-on-error-container);
    }
    .cap-notice { background: var(--mat-sys-tertiary-container); color: var(--mat-sys-on-tertiary-container); }
  `,
})
export class ScoreSummaryComponent {
  readonly score = input.required<number>();
  readonly capApplied = input(false);
  readonly capReason = input<string | null | undefined>(null);
  /** Name of the option that produced the result (002 FR-005). */
  readonly optionName = input<string | null | undefined>(null);
  /** Citations downgraded to gaps because they were not found in the CV (002 FR-020). */
  readonly unverifiedCitations = input<number | null | undefined>(0);

  protected readonly unverified = computed(() => Math.max(0, this.unverifiedCitations() ?? 0));
  protected readonly unverifiedText = computed(() => {
    const n = this.unverified();
    return `${n} citation${n === 1 ? '' : 's'} could not be verified in your CV and ${n === 1 ? 'was' : 'were'} treated as ${n === 1 ? 'a gap' : 'gaps'}.`;
  });

  protected readonly clamped = computed(() =>
    Math.max(0, Math.min(100, Math.round(this.score() ?? 0))),
  );
  protected readonly band = computed(() => {
    const s = this.clamped();
    if (s >= 80) return 'Strong match';
    if (s >= 60) return 'Good match';
    if (s >= 40) return 'Partial match';
    return 'Weak match';
  });
}
