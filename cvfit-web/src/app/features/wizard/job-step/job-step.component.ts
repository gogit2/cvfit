import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

import { AnalysisStore } from '../../../core/analysis.store';
import { JD_MAX, jdErrorFor, jdErrorText } from '../../../core/input-validation';
import { STEP_TITLES, WizardStep } from '../../../core/wizard.store';

/** Step 2 — "Paste the job description" with a live counter and bounds message (100–15,000). */
@Component({
  selector: 'app-job-step',
  imports: [DecimalPipe, MatFormFieldModule, MatInputModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="step" data-testid="step-job" aria-labelledby="step-job-title">
      <h2 id="step-job-title" class="step-heading" tabindex="-1">{{ title }}</h2>
      <p class="step-lead">Paste the full job ad, including the requirements section.</p>
      <mat-form-field appearance="outline" class="jd-field" subscriptSizing="dynamic">
        <mat-label>Job description</mat-label>
        <textarea
          matInput
          id="job-description"
          rows="12"
          placeholder="Paste the full job description here"
          [value]="store.jobDescription()"
          (input)="onInput($event)"
          (blur)="touched.set(true)"
          [attr.aria-invalid]="showError()"
          aria-describedby="jd-error"
        ></textarea>
        <mat-hint align="start">Between 100 and 15,000 characters.</mat-hint>
        <mat-hint align="end" id="jd-counter" class="jd-counter" [class.over]="length() > JD_MAX">
          {{ length() | number: '1.0-0' : 'en-US' }} / 15,000
        </mat-hint>
      </mat-form-field>
      <p id="jd-error" class="field-error jd-error" aria-live="polite">
        @if (showError()) {
          {{ errorText() }}
        }
      </p>
    </section>
  `,
  styleUrl: '../step.scss',
  styles: `
    .jd-field { width: 100%; }
    .jd-counter.over { color: var(--mat-sys-error); }
    .jd-error { margin-top: 0; }
  `,
})
export class JobStepComponent {
  protected readonly store = inject(AnalysisStore);
  protected readonly title = STEP_TITLES[WizardStep.JOB];
  protected readonly JD_MAX = JD_MAX;

  readonly touched = signal(false);
  readonly length = computed(() => this.store.jobDescription().trim().length);
  readonly error = computed(() => jdErrorFor(this.store.jobDescription()));
  readonly showError = computed(() => this.error() !== null && (this.touched() || this.length() > 0));
  readonly errorText = computed(() => jdErrorText(this.store.jobDescription()));

  protected onInput(event: Event): void {
    this.store.setJobDescription((event.target as HTMLTextAreaElement).value);
  }
}
