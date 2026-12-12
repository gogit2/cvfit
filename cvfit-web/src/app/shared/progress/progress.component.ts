import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatIconModule } from '@angular/material/icon';

export const DEFAULT_PROGRESS_STEPS = [
  'Reading your CV…',
  'Matching to the job…',
  'Writing your intro…',
];

/** Milliseconds between step labels (estimated; the API gives no progress events). */
const STEP_INTERVAL_MS = 5000;

@Component({
  selector: 'app-progress',
  imports: [MatProgressBarModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="progress" aria-labelledby="progress-title">
      <h2 id="progress-title" class="title">Analyzing…</h2>
      <mat-progress-bar mode="indeterminate" aria-label="Analysis in progress" />
      <p class="current" aria-live="polite" role="status">{{ currentLabel() }}</p>
      <ol class="steps">
        @for (step of steps(); track step; let i = $index) {
          <li [class.done]="i < current()" [class.active]="i === current()"
              [attr.aria-current]="i === current() ? 'step' : null">
            <mat-icon aria-hidden="true">{{ i < current() ? 'check_circle' : (i === current() ? 'pending' : 'radio_button_unchecked') }}</mat-icon>
            <span>{{ step }}</span>
          </li>
        }
      </ol>
    </section>
  `,
  styles: `
    .progress {
      padding: var(--cv-space-5); border-radius: var(--cv-radius-card);
      background: var(--mat-sys-surface-container-lowest); border: 1px solid var(--mat-sys-outline-variant);
      box-shadow: var(--cv-shadow-card);
    }
    .title { font: var(--mat-sys-title-medium); margin: 0 0 12px; }
    .current { margin: 12px 0 8px; font-weight: 500; }
    .steps { list-style: none; padding: 0; margin: 0; display: grid; gap: 4px; }
    li { display: flex; align-items: center; gap: var(--cv-space-2); color: var(--mat-sys-on-surface-variant); }
    mat-progress-bar { border-radius: 4px; }
    li.active { color: var(--mat-sys-on-surface); font-weight: 500; }
    li.done mat-icon { color: var(--mat-sys-primary); }
  `,
})
export class ProgressComponent {
  readonly steps = input<string[]>(DEFAULT_PROGRESS_STEPS);

  protected readonly current = signal(0);
  protected readonly currentLabel = computed(() => this.steps()[this.current()] ?? '');

  constructor() {
    const timer = setInterval(() => {
      this.current.update((i) => Math.min(i + 1, this.steps().length - 1));
    }, STEP_INTERVAL_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}
