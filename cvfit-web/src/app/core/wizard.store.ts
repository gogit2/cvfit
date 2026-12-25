import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';

import { ApiKeyStore } from './api-key.store';
import { AnalysisStore } from './analysis.store';
import { ApiError } from './api.models';
import { isValidCvFile, isValidJobDescription } from './input-validation';

/** Wizard steps (003 data-model). HERO is the landing view and not part of the stepper. */
export enum WizardStep {
  HERO = 'HERO',
  UPLOAD = 'UPLOAD',
  JOB = 'JOB',
  OPTION = 'OPTION',
  RUN_WITH_AI = 'RUN_WITH_AI',
  RESULTS = 'RESULTS',
}

/** Step headings (contracts/ui-contract.md); also used by the stepper and the live announcement. */
export const STEP_TITLES: Record<WizardStep, string> = {
  [WizardStep.HERO]: 'Make your CV fit the job',
  [WizardStep.UPLOAD]: 'Upload your CV',
  [WizardStep.JOB]: 'Paste the job description',
  [WizardStep.OPTION]: 'Choose how to analyze',
  [WizardStep.RUN_WITH_AI]: 'Run it with your AI',
  [WizardStep.RESULTS]: 'Your CV fit',
};

const FILE_ERRORS = ['CV_FILE_MISSING', 'FILE_TOO_LARGE', 'UNSUPPORTED_FORMAT', 'UNREADABLE_FILE', 'EMPTY_CV_TEXT'];
const JOB_ERRORS = ['JOB_DESCRIPTION_EMPTY', 'JOB_DESCRIPTION_TOO_SHORT', 'JOB_DESCRIPTION_TOO_LONG'];
const KEY_ERRORS = ['API_KEY_REQUIRED', 'API_KEY_INVALID'];
const OPTION_ERRORS = [
  'CONSENT_REQUIRED',
  'TRAINING_CONSENT_REQUIRED',
  'OPTION_NOT_ENABLED',
  'AI_UNAVAILABLE',
  'AI_INVALID_OUTPUT',
  'AI_ACCOUNT_LIMIT',
  'RATE_LIMITED',
  ...KEY_ERRORS,
];

/** Error → step that fixes it (research R4); null when no step can fix it (e.g. network errors). */
export function stepForError(code: ApiError['code'] | string | null | undefined): WizardStep | null {
  if (!code) return null;
  if (FILE_ERRORS.includes(code)) return WizardStep.UPLOAD;
  if (JOB_ERRORS.includes(code)) return WizardStep.JOB;
  if (OPTION_ERRORS.includes(code)) return WizardStep.OPTION;
  if (code.startsWith('MANUAL_ANSWER_')) return WizardStep.RUN_WITH_AI;
  return null;
}

/** Label of the "Fix this" action for an error (option errors read "Choose another option"). */
export function fixActionLabel(step: WizardStep | null, code?: string): string | null {
  if (!step) return null;
  if (code && KEY_ERRORS.includes(code)) return 'Change the key';
  return step === WizardStep.OPTION ? 'Choose another option' : 'Fix this';
}

/**
 * Wizard navigation state (in memory only). The `AnalysisStore` stays the single source of truth
 * for the file, job description, option, consents, manual prompt/answer and results; this store
 * derives step validity from it and decides which steps can be opened.
 */
@Injectable({ providedIn: 'root' })
export class WizardStore {
  private readonly store = inject(AnalysisStore);
  private readonly keys = inject(ApiKeyStore);

  private readonly _current = signal<WizardStep>(WizardStep.HERO);
  /** Steps the user has moved past with a valid state. */
  private readonly passed = signal<ReadonlySet<WizardStep>>(new Set());
  /** Steps the user has opened at least once (reopenable while earlier steps stay valid). */
  private readonly visited = signal<ReadonlySet<WizardStep>>(new Set());
  /** True once a server analysis was submitted (the results step then stays reachable). */
  private readonly resultsOpened = signal(false);
  /** True between "Create prompt" and the prompt arriving (or failing). */
  private awaitingPrompt = false;

  readonly current = this._current.asReadonly();

  readonly isManualOption = computed(() => this.store.selectedOption()?.kind === 'MANUAL');

  readonly visibleSteps = computed<WizardStep[]>(() =>
    this.isManualOption()
      ? [WizardStep.UPLOAD, WizardStep.JOB, WizardStep.OPTION, WizardStep.RUN_WITH_AI, WizardStep.RESULTS]
      : [WizardStep.UPLOAD, WizardStep.JOB, WizardStep.OPTION, WizardStep.RESULTS],
  );

  /** True while an analysis, prompt or answer request runs; navigation is disabled. */
  readonly busy = computed(() => this.store.isBusy() || this.store.isSubmittingAnswer());

  readonly optionValid = computed(() => {
    const option = this.store.selectedOption();
    return (
      !!option?.available &&
      this.keys.ready(option) &&
      this.store.consent() &&
      (!option.requiresTrainingConsent || this.store.trainingConsent())
    );
  });

  /** Per-step validity (data-model `canProceed`). */
  readonly validity = computed<Record<WizardStep, boolean>>(() => ({
    [WizardStep.HERO]: true,
    [WizardStep.UPLOAD]: isValidCvFile(this.store.cvFile()),
    [WizardStep.JOB]: isValidJobDescription(this.store.jobDescription()),
    [WizardStep.OPTION]: this.optionValid(),
    [WizardStep.RUN_WITH_AI]: this.store.manualAnswer().trim().length > 0,
    [WizardStep.RESULTS]: true,
  }));

  readonly canProceed = computed(() => this.validity()[this._current()] && !this.busy());

  /** Can the analysis be submitted from the option step (all inputs valid)? */
  readonly canSubmit = computed(() => {
    const v = this.validity();
    return v[WizardStep.UPLOAD] && v[WizardStep.JOB] && v[WizardStep.OPTION] && !this.busy();
  });

  /** Completed steps: moved past and still valid, in order (a later step needs all earlier ones). */
  readonly completed = computed<ReadonlySet<WizardStep>>(() => {
    const out = new Set<WizardStep>();
    const passed = this.passed();
    const validity = this.validity();
    for (const step of this.visibleSteps()) {
      if (step === WizardStep.RUN_WITH_AI || step === WizardStep.RESULTS) break;
      if (!passed.has(step) || !validity[step]) break;
      out.add(step);
    }
    if (this.isManualOption() && this.store.manualPrompt() && passed.has(WizardStep.RUN_WITH_AI)) {
      out.add(WizardStep.RUN_WITH_AI);
    }
    return out;
  });

  /** Steps that the stepper / goTo may open right now besides the current one. */
  readonly reachable = computed<ReadonlySet<WizardStep>>(() => {
    const out = new Set<WizardStep>();
    const visited = this.visited();
    const validity = this.validity();
    // A step the user already moved past can be reopened while every earlier step is still valid
    // (its own state may have changed, e.g. consent is reset after each submission).
    for (const step of this.visibleSteps()) {
      if (step === WizardStep.RUN_WITH_AI || step === WizardStep.RESULTS) break;
      if (visited.has(step) || step === this._current()) out.add(step);
      else break;
      if (!validity[step]) break;
    }
    if (this.isManualOption() && this.store.manualPrompt()) out.add(WizardStep.RUN_WITH_AI);
    if (this.hasOutcome()) out.add(WizardStep.RESULTS);
    out.delete(this._current());
    return out;
  });

  /** Results, progress or a submission error exist for the results step. */
  readonly hasOutcome = computed(
    () =>
      this.store.result() !== null ||
      (this.resultsOpened() && (this.store.isLoading() || this.store.status() === 'error')),
  );

  /** 1-based position of the current step among the visible steps (0 for the hero). */
  readonly position = computed(() => this.visibleSteps().indexOf(this._current()) + 1);

  constructor() {
    // Follow asynchronous manual-flow outcomes: prompt ready → "Run with your AI";
    // answer accepted → results; prompt discarded ("Start over") → back to the option step.
    effect(() => {
      const prompt = this.store.manualPrompt();
      const manualStatus = this.store.manualStatus();
      const result = this.store.result();
      untracked(() => {
        if (this.awaitingPrompt && prompt) {
          this.awaitingPrompt = false;
          this.markPassed(WizardStep.OPTION);
          this.open(WizardStep.RUN_WITH_AI);
          return;
        }
        if (this.awaitingPrompt && !prompt && manualStatus === 'idle') this.awaitingPrompt = false;
        if (this._current() !== WizardStep.RUN_WITH_AI) return;
        if (result) {
          this.markPassed(WizardStep.RUN_WITH_AI);
          this.resultsOpened.set(true);
          this.open(WizardStep.RESULTS);
        } else if (!prompt && manualStatus === 'idle') {
          this.open(WizardStep.OPTION);
        }
      });
    });
  }

  /** From Home: opens the first step that still needs something (CV, then job, then option). */
  start(): void {
    for (const step of [WizardStep.UPLOAD, WizardStep.JOB]) {
      this.open(step);
      if (!this.validity()[step]) return;
      this.markPassed(step);
    }
    this.open(WizardStep.OPTION);
  }

  next(): void {
    const current = this._current();
    if (current === WizardStep.HERO) {
      this.start();
      return;
    }
    if (!this.canProceed()) return;
    const steps = this.visibleSteps();
    const nextStep = steps[steps.indexOf(current) + 1];
    if (!nextStep || nextStep === WizardStep.RESULTS || nextStep === WizardStep.RUN_WITH_AI) return;
    this.markPassed(current);
    this.open(nextStep);
  }

  back(): void {
    if (this.busy()) return;
    const steps = this.visibleSteps();
    const index = steps.indexOf(this._current());
    if (index <= 0) return;
    let target = steps[index - 1];
    // The manual step is only meaningful while a prompt exists.
    if (target === WizardStep.RUN_WITH_AI && !this.store.manualPrompt()) target = WizardStep.OPTION;
    this._current.set(target);
  }

  /** Opens a completed (or otherwise reachable) step; future steps are ignored. */
  goTo(step: WizardStep): void {
    if (this.busy() || step === this._current()) return;
    if (!this.reachable().has(step)) return;
    this._current.set(step);
  }

  /** Opens a step regardless of completion (used by "Fix this", which only targets earlier steps). */
  openForFix(step: WizardStep): void {
    if (this.busy()) return;
    if (step === WizardStep.RUN_WITH_AI && !this.store.manualPrompt()) step = WizardStep.OPTION;
    this._current.set(step);
  }

  stepForError(code: ApiError['code'] | string | null | undefined): WizardStep | null {
    return stepForError(code);
  }

  /**
   * Option step primary action: "Analyze" (server option → results step) or "Create prompt"
   * (manual option → "Run with your AI" once the prompt arrives). Consent is required again
   * before each analysis (001 FR-021b).
   */
  submit(): void {
    const file = this.store.cvFile();
    if (!this.canSubmit() || !file) return;
    const jd = this.store.jobDescription().trim();
    const option = this.store.selectedOption();
    const consent = this.store.consent();
    this.markPassed(WizardStep.UPLOAD, WizardStep.JOB);
    if (option?.kind === 'MANUAL') {
      this.resultsOpened.set(false);
      this.awaitingPrompt = true;
      this.store.createManualPrompt(file, jd, consent);
    } else {
      const needsTraining = !!option?.requiresTrainingConsent;
      this.store.analyze(file, jd, consent, needsTraining && this.store.trainingConsent());
      this.markPassed(WizardStep.OPTION);
      this.resultsOpened.set(true);
      this.open(WizardStep.RESULTS);
    }
    this.store.setConsent(false);
    this.store.setTrainingConsent(false);
  }

  /** "Start a new analysis": clears all data and opens the upload step (FR-007). */
  startOver(): void {
    this.store.reset();
    this.passed.set(new Set());
    this.visited.set(new Set());
    this.resultsOpened.set(false);
    this.awaitingPrompt = false;
    this.open(WizardStep.UPLOAD);
  }

  private open(step: WizardStep): void {
    this.visited.update((set) => new Set([...set, step]));
    this._current.set(step);
  }

  private markPassed(...steps: WizardStep[]): void {
    this.passed.update((set) => new Set([...set, ...steps]));
  }
}
