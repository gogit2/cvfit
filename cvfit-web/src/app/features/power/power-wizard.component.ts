import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';

import { AnalysisOptionId } from '../../core/api.models';
import {
  JD_MAX,
  TEX_ACCEPT_ATTRIBUTE,
  isValidJobDescription,
  isValidTexFile,
  jdErrorFor,
  jdErrorText,
  validateTexFile,
} from '../../core/input-validation';
import { ApiKeyStore } from '../../core/api-key.store';
import { JobHandoffService } from '../../core/job-handoff.service';
import { PowerStore } from '../../core/power/power.store';
import { StepperComponent, StepperItem } from '../../shared/stepper/stepper.component';
import { OptionPickerComponent } from '../option-picker/option-picker.component';
import { UploadDropzoneComponent } from '../upload-dropzone/upload-dropzone.component';
import { consentTextFor, trainingConsentLabelFor } from '../wizard/option-step/option-step.component';
import { POWER_PRIVACY_NOTE, POWER_STEP_TITLES, PowerStep } from './power-steps';
import { PowerManualStepComponent } from './manual-step/manual-step.component';
import { PowerReviewStepComponent } from './review-step/review-step.component';

export { POWER_PRIVACY_NOTE, POWER_STEP_TITLES, PowerStep, powerStepForError } from './power-steps';

/** Route /power — "Power my CV": tailor a LaTeX CV to a job (spec 004). */
@Component({
  selector: 'app-power-wizard',
  imports: [
    DecimalPipe,
    RouterLink,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    OptionPickerComponent,
    PowerManualStepComponent,
    PowerReviewStepComponent,
    StepperComponent,
    UploadDropzoneComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './power-wizard.component.html',
  styleUrls: ['../wizard/step.scss', './power-wizard.component.scss'],
})
export class PowerWizardComponent {
  protected readonly store = inject(PowerStore);
  private readonly keys = inject(ApiKeyStore);
  protected readonly Step = PowerStep;
  protected readonly titles = POWER_STEP_TITLES;
  protected readonly privacyNote = POWER_PRIVACY_NOTE;
  protected readonly texAccept = TEX_ACCEPT_ATTRIBUTE;
  protected readonly texValidator = validateTexFile;
  protected readonly JD_MAX = JD_MAX;

  readonly current = signal<PowerStep>(PowerStep.UPLOAD);
  readonly jdTouched = signal(false);

  /** The "Run it with your AI" step appears only for the manual options. */
  private readonly order = computed(() =>
    Object.values(PowerStep).filter((s) => s !== PowerStep.MANUAL || this.store.isManual()),
  );
  readonly steps = computed<StepperItem[]>(() => this.order().map((id) => ({ id, title: POWER_STEP_TITLES[id] })));
  /** Prefilled from the match results (US4). */
  readonly jdFromResults = signal(false);

  readonly validity = computed<Record<PowerStep, boolean>>(() => {
    const option = this.store.selectedOption();
    return {
      [PowerStep.UPLOAD]: isValidTexFile(this.store.texFile()),
      [PowerStep.JOB]: isValidJobDescription(this.store.jobDescription()),
      [PowerStep.OPTION]:
        !!option?.available && this.keys.ready(option) && this.store.consent() && (!option.requiresTrainingConsent || this.store.trainingConsent()),
      [PowerStep.MANUAL]: true,
      [PowerStep.REVIEW]: true,
    };
  });

  /** Steps the user can open from the stepper: earlier valid ones, and the review once it ran. */
  readonly reachable = computed(() => {
    const out = new Set<string>();
    const v = this.validity();
    for (const step of [PowerStep.UPLOAD, PowerStep.JOB, PowerStep.OPTION]) {
      out.add(step);
      if (!v[step]) break;
    }
    const manualStarted =
      this.store.isManual() && (this.store.manualStatus() !== 'idle' || this.store.manualError() !== null);
    if (manualStarted) out.add(PowerStep.MANUAL);
    if (this.store.status() !== 'idle') out.add(PowerStep.REVIEW);
    return out;
  });
  readonly completed = computed(() => {
    const out = new Set<string>();
    const v = this.validity();
    const order = this.order();
    const index = order.indexOf(this.current());
    for (const step of [PowerStep.UPLOAD, PowerStep.JOB]) {
      if (!v[step] || order.indexOf(step) >= index) break;
      out.add(step);
    }
    return out;
  });

  readonly jdLength = computed(() => this.store.jobDescription().trim().length);
  readonly jdShowError = computed(
    () => jdErrorFor(this.store.jobDescription()) !== null && (this.jdTouched() || this.jdLength() > 0),
  );
  readonly jdErrorText = computed(() => jdErrorText(this.store.jobDescription()));
  readonly consentText = computed(() => consentTextFor(this.store.selectedOption()));
  readonly trainingLabel = computed(() => {
    const o = this.store.selectedOption();
    return o ? trainingConsentLabelFor(o) : '';
  });
  readonly canRun = computed(() => {
    const v = this.validity();
    return v[PowerStep.UPLOAD] && v[PowerStep.JOB] && v[PowerStep.OPTION] && !this.store.isLoading();
  });

  constructor() {
    if (this.store.optionsStatus() === 'idle') this.store.loadOptions();
    const jd = inject(JobHandoffService).take();
    if (jd) {
      this.store.reset();
      this.store.setJobDescription(jd);
      this.jdFromResults.set(true);
    }
  }

  goTo(step: string): void {
    if (this.store.isLoading() || !this.reachable().has(step)) return;
    this.current.set(step as PowerStep);
  }

  next(): void {
    const step = this.current();
    if (!this.validity()[step]) return;
    const order = this.order();
    const nextStep = order[order.indexOf(step) + 1];
    if (nextStep && nextStep !== PowerStep.REVIEW && nextStep !== PowerStep.MANUAL) this.current.set(nextStep);
  }

  back(): void {
    const order = this.order();
    const index = order.indexOf(this.current());
    if (index > 0 && !this.store.isLoading()) this.current.set(order[index - 1]);
  }

  onJobInput(event: Event): void {
    this.store.setJobDescription((event.target as HTMLTextAreaElement).value);
  }

  onOptionSelected(id: AnalysisOptionId): void {
    this.store.selectOption(id);
  }

  run(): void {
    if (!this.canRun()) return;
    if (this.store.isManual()) {
      this.store.requestManualPrompt();
      this.current.set(PowerStep.MANUAL);
      return;
    }
    this.store.run();
    this.current.set(PowerStep.REVIEW);
  }

  onManualDone(): void {
    this.current.set(PowerStep.REVIEW);
  }

  fix(step: PowerStep): void {
    this.store.clearError();
    this.current.set(step);
  }

  startOver(): void {
    this.store.reset();
    this.jdTouched.set(false);
    this.current.set(PowerStep.UPLOAD);
  }
}
