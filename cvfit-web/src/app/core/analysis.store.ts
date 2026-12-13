import { Injectable, computed, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';

import {
  AnalysisOption,
  AnalysisOptionId,
  AnalysisResult,
  ApiError,
  DEFAULT_INTRO_OPTIONS,
  IntroOptions,
  ManualOptionId,
  ManualPrompt,
  isManualOptionId,
} from './api.models';
import { ApiService, OptionSelection } from './api.service';
import { defaultOptionName, toApiError, withOptionName } from './error-messages';

export type RequestStatus = 'idle' | 'loading' | 'success' | 'error';

/**
 * Manual ("use your own AI") flow state:
 * idle → preparing (POST manual-prompts) → ready (prompt shown) → submitting (POST manual-analyses)
 * → back to idle on success (results shown), or ready with `manualError` on failure.
 */
export type ManualStatus = 'idle' | 'preparing' | 'ready' | 'submitting';

/** Picks the option to preselect: the available default, else the first available one (FR-003). */
export function pickDefaultOption(options: readonly AnalysisOption[]): AnalysisOptionId | null {
  const available = options.filter((o) => o.available);
  return (available.find((o) => o.isDefault) ?? available[0])?.id ?? null;
}

/**
 * In-memory application state (signals). Nothing is persisted: no localStorage,
 * sessionStorage, IndexedDB or cookies — a page refresh clears everything (FR-020, FR-022;
 * 002 FR-021: the manual-flow CV text lives only here).
 */
@Injectable({ providedIn: 'root' })
export class AnalysisStore {
  private readonly api = inject(ApiService);

  private readonly _status = signal<RequestStatus>('idle');
  private readonly _result = signal<AnalysisResult | null>(null);
  private readonly _error = signal<ApiError | null>(null);
  private readonly _introOptions = signal<Required<IntroOptions>>({ ...DEFAULT_INTRO_OPTIONS });
  private readonly _introStatus = signal<RequestStatus>('idle');
  private readonly _introError = signal<ApiError | null>(null);

  // Analysis options (002)
  private readonly _options = signal<AnalysisOption[]>([]);
  private readonly _optionsStatus = signal<RequestStatus>('idle');
  private readonly _optionsError = signal<ApiError | null>(null);
  private readonly _selectedOptionId = signal<AnalysisOptionId | null>(null);
  /** Training-use consent given for the analysis that produced the current result (reused for regenerate). */
  private resultTrainingConsent = false;

  // Manual flow (002 US2/US3)
  private readonly _manualPrompt = signal<ManualPrompt | null>(null);
  private readonly _manualOption = signal<ManualOptionId | null>(null);
  private readonly _manualStatus = signal<ManualStatus>('idle');
  private readonly _manualError = signal<ApiError | null>(null);
  private readonly _manualIntroPrompt = signal<string | null>(null);
  private readonly _manualAnswer = signal('');

  // Wizard inputs (003): held here so every step shares one source of truth; memory only.
  private readonly _cvFile = signal<File | null>(null);
  private readonly _jobDescription = signal('');
  private readonly _consent = signal(false);
  private readonly _trainingConsent = signal(false);

  readonly status = this._status.asReadonly();
  readonly result = this._result.asReadonly();
  readonly error = this._error.asReadonly();
  readonly introOptions = this._introOptions.asReadonly();
  readonly introStatus = this._introStatus.asReadonly();
  readonly introError = this._introError.asReadonly();

  readonly options = this._options.asReadonly();
  readonly optionsStatus = this._optionsStatus.asReadonly();
  readonly optionsError = this._optionsError.asReadonly();
  readonly selectedOptionId = this._selectedOptionId.asReadonly();
  readonly selectedOption = computed(
    () => this._options().find((o) => o.id === this._selectedOptionId()) ?? null,
  );

  readonly manualPrompt = this._manualPrompt.asReadonly();
  readonly manualOption = this._manualOption.asReadonly();
  readonly manualStatus = this._manualStatus.asReadonly();
  readonly manualError = this._manualError.asReadonly();
  readonly manualIntroPrompt = this._manualIntroPrompt.asReadonly();
  /** The AI answer pasted in the manual flow (kept while moving between wizard steps). */
  readonly manualAnswer = this._manualAnswer.asReadonly();

  readonly cvFile = this._cvFile.asReadonly();
  readonly jobDescription = this._jobDescription.asReadonly();
  readonly consent = this._consent.asReadonly();
  readonly trainingConsent = this._trainingConsent.asReadonly();

  readonly isLoading = computed(() => this._status() === 'loading');
  readonly isPreparingPrompt = computed(() => this._manualStatus() === 'preparing');
  readonly isSubmittingAnswer = computed(() => this._manualStatus() === 'submitting');
  /** True while any form submission is in flight. */
  readonly isBusy = computed(() => this.isLoading() || this.isPreparingPrompt());
  readonly isRegenerating = computed(() => this._introStatus() === 'loading');

  /** True when the shown result came from a manual (copy/paste) option. */
  readonly isManualResult = computed(() => isManualOptionId(this._result()?.option));
  /** Display name of the option that produced the shown result (FR-005). */
  readonly resultOptionName = computed(() => this.optionName(this._result()?.option) ?? null);

  private analysisSub?: Subscription;
  private introSub?: Subscription;
  private optionsSub?: Subscription;
  private manualSub?: Subscription;

  /** GET /options; preselects the available default. Safe to call again to retry. */
  loadOptions(): void {
    this.optionsSub?.unsubscribe();
    this._optionsStatus.set('loading');
    this._optionsError.set(null);
    this.optionsSub = this.api.getOptions().subscribe({
      next: (options) => {
        const list = Array.isArray(options) ? options : [];
        this._options.set(list);
        const current = list.find((o) => o.id === this._selectedOptionId() && o.available);
        this._selectedOptionId.set(current ? current.id : pickDefaultOption(list));
        this._optionsStatus.set('success');
      },
      error: (err: ApiError) => {
        this._options.set([]);
        this._selectedOptionId.set(null);
        this._optionsError.set(err);
        this._optionsStatus.set('error');
      },
    });
  }

  /**
   * Sets the CV file. Changing it after a manual prompt was created discards the prompt and
   * any pasted answer (003 FR-005).
   */
  setCvFile(file: File | null): void {
    if (file === this._cvFile()) return;
    this._cvFile.set(file);
    this.discardManualPromptForEdit();
  }

  /** Sets the job description; editing it after a manual prompt was created discards the prompt (003 FR-005). */
  setJobDescription(text: string): void {
    if (text === this._jobDescription()) return;
    this._jobDescription.set(text);
    this.discardManualPromptForEdit();
  }

  setConsent(value: boolean): void {
    this._consent.set(value);
  }

  setTrainingConsent(value: boolean): void {
    this._trainingConsent.set(value);
  }

  setManualAnswer(answer: string): void {
    this._manualAnswer.set(answer);
  }

  /** Selects an available option; unavailable or unknown ids are ignored. */
  selectOption(id: AnalysisOptionId): void {
    const option = this._options().find((o) => o.id === id);
    if (option?.available) this._selectedOptionId.set(id);
  }

  optionName(id: string | null | undefined): string | undefined {
    if (!id) return undefined;
    return this._options().find((o) => o.id === id)?.name ?? defaultOptionName(id);
  }

  /** Server-side analysis with the selected option. */
  analyze(cvFile: File, jobDescription: string, consent: boolean, trainingConsent = false): void {
    this.cancelAll();
    this.clearManual();
    this._result.set(null);
    this._introError.set(null);
    this._introStatus.set('idle');

    if (!consent) {
      this.fail(toApiError('CONSENT_REQUIRED'));
      return;
    }
    const selected = this.selectedOption();
    if (selected?.requiresTrainingConsent && !trainingConsent) {
      this.fail(toApiError('TRAINING_CONSENT_REQUIRED'));
      return;
    }
    const option = selected?.id;
    const sendTraining = !!selected?.requiresTrainingConsent && trainingConsent;
    const selection: OptionSelection = {};
    if (option) selection.option = option;
    if (sendTraining) selection.trainingConsent = true;

    this._error.set(null);
    this._status.set('loading');
    this.analysisSub = this.api
      .analyze(cvFile, jobDescription, consent, { ...this._introOptions() }, selection)
      .subscribe({
        next: (result) => {
          this.resultTrainingConsent = sendTraining;
          this.setResult(result);
        },
        error: (err: ApiError) => this.fail(this.nameOption(err, option)),
      });
  }

  /** Manual options: builds the copy/paste prompt (POST /manual-prompts). Nothing is sent to an AI. */
  createManualPrompt(cvFile: File, jobDescription: string, consent: boolean): void {
    this.cancelAll();
    this.clearManual();
    this._result.set(null);
    this._introError.set(null);
    this._introStatus.set('idle');
    this._error.set(null);
    this._status.set('idle');

    if (!consent) {
      this.fail(toApiError('CONSENT_REQUIRED'));
      return;
    }
    const id = this._selectedOptionId();
    if (!isManualOptionId(id)) {
      this.fail(toApiError('OPTION_NOT_ENABLED'));
      return;
    }

    this._manualStatus.set('preparing');
    this._manualOption.set(id);
    this.manualSub = this.api
      .createManualPrompt(cvFile, jobDescription, consent, id, { ...this._introOptions() })
      .subscribe({
        next: (prompt) => {
          this._manualPrompt.set(prompt);
          this._manualStatus.set('ready');
        },
        error: (err: ApiError) => {
          this._manualStatus.set('idle');
          this._manualOption.set(null);
          this.fail(err);
        },
      });
  }

  /** Submits the pasted AI answer (POST /manual-analyses). Errors stay on the manual step. */
  submitManualAnswer(answer: string): void {
    const prompt = this._manualPrompt();
    const option = this._manualOption();
    if (!prompt || !option || this._manualStatus() === 'submitting') return;

    this.manualSub?.unsubscribe();
    this._manualError.set(null);
    this._manualStatus.set('submitting');
    this.manualSub = this.api
      .createManualAnalysis({
        option,
        cvText: prompt.cvText,
        introOptions: { ...DEFAULT_INTRO_OPTIONS, ...prompt.introOptions },
        answer,
      })
      .subscribe({
        next: (result) => {
          this.resultTrainingConsent = false;
          this.clearManual();
          this.setResult(result);
        },
        error: (err: ApiError) => {
          this._manualError.set(err);
          this._manualStatus.set('ready');
        },
      });
  }

  /** Leaves the manual flow and discards the prompt and CV text. */
  cancelManual(): void {
    this.manualSub?.unsubscribe();
    this.clearManual();
  }

  setIntroOptions(patch: IntroOptions): void {
    this._introOptions.update((current) => ({ ...current, ...patch }));
  }

  /** Regenerates only the intro paragraph from the held profiles (FR-015), with the result's option (FR-013). */
  regenerateIntro(): void {
    const current = this._result();
    if (!current) return;
    if (isManualOptionId(current.option)) {
      this.createManualIntroPrompt();
      return;
    }

    this.introSub?.unsubscribe();
    this._introError.set(null);
    this._introStatus.set('loading');
    const option = current.option ?? this._selectedOptionId() ?? undefined;
    const selection: OptionSelection = {};
    if (option) selection.option = option;
    if (option && this.resultTrainingConsent) selection.trainingConsent = true;
    this.introSub = this.api
      .regenerateIntro(current.candidateProfile, current.jobProfile, { ...this._introOptions() }, selection)
      .subscribe({
        next: (intro) => this.replaceIntro(intro),
        error: (err: ApiError) => {
          this._introError.set(this.nameOption(err, option));
          this._introStatus.set('error');
        },
      });
  }

  /** Manual results: gets a short copy/paste prompt for a new intro (FR-022). */
  createManualIntroPrompt(): void {
    const current = this._result();
    if (!current) return;
    this.introSub?.unsubscribe();
    this._introError.set(null);
    this._introStatus.set('loading');
    this.introSub = this.api
      .createManualIntroPrompt(current.candidateProfile, current.jobProfile, { ...this._introOptions() })
      .subscribe({
        next: ({ prompt }) => {
          this._manualIntroPrompt.set(prompt);
          this._introStatus.set('idle');
        },
        error: (err: ApiError) => {
          this._introError.set(err);
          this._introStatus.set('error');
        },
      });
  }

  /** Manual results: submits the pasted intro answer; replaces only the intro. */
  submitManualIntro(answer: string): void {
    if (!this._result() || this._manualIntroPrompt() === null) return;
    this.introSub?.unsubscribe();
    this._introError.set(null);
    this._introStatus.set('loading');
    this.introSub = this.api.createManualIntro(answer, { ...this._introOptions() }).subscribe({
      next: (intro) => {
        this._manualIntroPrompt.set(null);
        this.replaceIntro(intro);
      },
      error: (err: ApiError) => {
        this._introError.set(err);
        this._introStatus.set('error');
      },
    });
  }

  cancelManualIntro(): void {
    this.introSub?.unsubscribe();
    this._manualIntroPrompt.set(null);
    this._introStatus.set('idle');
    this._introError.set(null);
  }

  clearError(): void {
    this._error.set(null);
    if (this._status() === 'error') this._status.set('idle');
  }

  reset(): void {
    this.cancelAll();
    this.clearManual();
    this._status.set('idle');
    this._result.set(null);
    this._error.set(null);
    this._introOptions.set({ ...DEFAULT_INTRO_OPTIONS });
    this._introStatus.set('idle');
    this._introError.set(null);
    this._manualIntroPrompt.set(null);
    this.resultTrainingConsent = false;
    this._cvFile.set(null);
    this._jobDescription.set('');
    this._consent.set(false);
    this._trainingConsent.set(false);
  }

  private setResult(result: AnalysisResult): void {
    this._result.set(result);
    this._introOptions.set({ ...DEFAULT_INTRO_OPTIONS, ...result.intro?.options });
    this._manualIntroPrompt.set(null);
    this._error.set(null);
    this._status.set('success');
  }

  private replaceIntro(intro: AnalysisResult['intro']): void {
    this._result.update((r) => (r ? { ...r, intro } : r));
    this._introStatus.set('success');
  }

  private fail(err: ApiError): void {
    this._error.set(err);
    this._status.set('error');
  }

  private nameOption(err: ApiError, option: string | undefined): ApiError {
    return withOptionName(err, option, (id) => this.optionName(id));
  }

  private clearManual(): void {
    this._manualPrompt.set(null);
    this._manualOption.set(null);
    this._manualStatus.set('idle');
    this._manualError.set(null);
    this._manualAnswer.set('');
  }

  private discardManualPromptForEdit(): void {
    if (this._manualPrompt() !== null || this._manualStatus() !== 'idle') {
      this.manualSub?.unsubscribe();
      this.manualSub = undefined;
      this.clearManual();
    }
  }

  private cancelAll(): void {
    this.analysisSub?.unsubscribe();
    this.introSub?.unsubscribe();
    this.manualSub?.unsubscribe();
    this.analysisSub = undefined;
    this.introSub = undefined;
    this.manualSub = undefined;
  }
}
