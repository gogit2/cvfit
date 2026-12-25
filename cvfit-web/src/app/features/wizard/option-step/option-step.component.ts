import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import { ApiKeyStore } from '../../../core/api-key.store';
import { AnalysisStore } from '../../../core/analysis.store';
import { AnalysisOption, AnalysisOptionId } from '../../../core/api.models';
import { STEP_TITLES, WizardStep, WizardStore, fixActionLabel } from '../../../core/wizard.store';
import { ErrorBannerComponent } from '../../../shared/error-banner/error-banner.component';
import { OptionPickerComponent } from '../../option-picker/option-picker.component';

export const CONTACT_DETAILS_NOTE =
  'Contact details (email addresses, phone numbers and web or profile links) are removed from your CV text first.';
export const MANUAL_CONSENT_TEXT =
  'CVFit reads your file only to build the prompt (nothing stored). You will send the prompt to your own AI; CVFit does not send it to any AI.';
export const LOCAL_CONSENT_TEXT =
  'Your CV stays on the CVFit server and is analyzed by a local model. It is processed only for this request and is not saved.';
export const GENERIC_CONSENT_TEXT =
  'Your CV is processed only for this request, is not saved, and is sent to an external AI service for analysis.';

/** Consent notice naming who receives the CV for the selected option (002 FR-006). */
export function consentTextFor(option: AnalysisOption | null): string {
  if (!option) return GENERIC_CONSENT_TEXT;
  if (option.kind === 'MANUAL') return MANUAL_CONSENT_TEXT;
  if (option.id === 'LOCAL') return LOCAL_CONSENT_TEXT;
  return `Your CV is processed only for this request, is not saved, and is sent to ${option.recipient} for analysis.`;
}

/** Training-use consent label (002 FR-008); names the provider. */
export function trainingConsentLabelFor(option: AnalysisOption): string {
  if (option.id === 'GEMINI') {
    return 'I agree that Google may use my CV and the job description to improve its products (Gemini free tier).';
  }
  return `I agree that ${option.recipient} may use my CV and the job description to improve its products.`;
}

/** Step 3 — "Choose how to analyze": option picker, consents and the final action. */
@Component({
  selector: 'app-option-step',
  imports: [
    RouterLink,
    MatButtonModule,
    MatCheckboxModule,
    MatIconModule,
    MatProgressSpinnerModule,
    ErrorBannerComponent,
    OptionPickerComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './option-step.component.html',
  styleUrls: ['../step.scss', './option-step.component.scss'],
})
export class OptionStepComponent {
  protected readonly store = inject(AnalysisStore);
  protected readonly wizard = inject(WizardStore);
  private readonly keys = inject(ApiKeyStore);
  protected readonly title = STEP_TITLES[WizardStep.OPTION];
  protected readonly contactNote = CONTACT_DETAILS_NOTE;

  readonly selectedOption = this.store.selectedOption;
  readonly isManual = computed(() => this.selectedOption()?.kind === 'MANUAL');
  readonly needsTrainingConsent = computed(() => !!this.selectedOption()?.requiresTrainingConsent);
  readonly consentText = computed(() => consentTextFor(this.selectedOption()));
  readonly trainingConsentLabel = computed(() => {
    const o = this.selectedOption();
    return o ? trainingConsentLabelFor(o) : '';
  });
  readonly noOptions = computed(
    () => this.store.optionsStatus() === 'success' && this.store.options().length === 0,
  );
  readonly noneAvailable = computed(
    () => this.store.optionsStatus() === 'success' && this.store.options().length > 0 && !this.selectedOption(),
  );
  readonly submitLabel = computed(() => {
    if (this.store.isLoading()) return 'Analyzing…';
    if (this.store.isPreparingPrompt()) return 'Preparing prompt…';
    return this.isManual() ? 'Create prompt' : 'Analyze';
  });
  readonly canSubmit = this.wizard.canSubmit;
  readonly needsKey = computed(() => {
    const o = this.selectedOption();
    return !!o && !this.keys.ready(o);
  });
  readonly inputsValid = computed(() => {
    const v = this.wizard.validity();
    return v[WizardStep.UPLOAD] && v[WizardStep.JOB];
  });

  /** Prompt-creation errors are shown here (server analyses show theirs on the results step). */
  readonly promptError = computed(() => {
    const err = this.store.error();
    return this.store.status() === 'error' && err && !this.store.result() && this.isManual() ? err : null;
  });
  readonly fixStep = computed(() => {
    const step = this.wizard.stepForError(this.promptError()?.code);
    return step && step !== WizardStep.OPTION ? step : null;
  });
  readonly fixLabel = computed(() => fixActionLabel(this.fixStep()));

  constructor() {
    if (this.store.optionsStatus() === 'idle') this.store.loadOptions();
  }

  /** Changing option resets both consents because the named recipient changed (002 FR-007). */
  onOptionSelected(id: AnalysisOptionId): void {
    if (id === this.store.selectedOptionId()) return;
    this.store.selectOption(id);
    this.store.setConsent(false);
    this.store.setTrainingConsent(false);
  }

  protected retryOptions(): void {
    this.store.loadOptions();
  }

  protected fix(): void {
    const step = this.fixStep();
    if (step) this.wizard.openForFix(step);
  }

  submit(): void {
    this.wizard.submit();
  }
}
