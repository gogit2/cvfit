import { Injectable, computed, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';

import { AnalysisOption, AnalysisOptionId, ApiError, isManualOptionId } from '../api.models';
import { ApiService } from '../api.service';
import { pickDefaultOption } from '../analysis.store';
import { withOptionName } from '../error-messages';
import { PowerApiService } from './power-api.service';
import { PowerManualPrompt, PowerResult } from './power.models';
import { assembleTex, coverageAfter, poweredFileName } from './tex-assembler';

export type PowerStatus = 'idle' | 'loading' | 'ready' | 'error';

/**
 * Power my CV state (signals, memory only — nothing is stored in the browser or on the server).
 * The tailored file is built here from the result and the accepted changes (research R7).
 */
@Injectable({ providedIn: 'root' })
export class PowerStore {
  private readonly api = inject(PowerApiService);
  private readonly optionsApi = inject(ApiService);

  private readonly _texFile = signal<File | null>(null);
  private readonly _jobDescription = signal('');
  private readonly _options = signal<AnalysisOption[]>([]);
  private readonly _optionsStatus = signal<'idle' | 'loading' | 'success' | 'error'>('idle');
  private readonly _selectedOptionId = signal<AnalysisOptionId | null>(null);
  private readonly _consent = signal(false);
  private readonly _trainingConsent = signal(false);
  private readonly _status = signal<PowerStatus>('idle');
  private readonly _error = signal<ApiError | null>(null);
  private readonly _result = signal<PowerResult | null>(null);
  private readonly _accepted = signal<ReadonlyMap<string, boolean>>(new Map());
  private readonly _manualPrompt = signal<PowerManualPrompt | null>(null);
  private readonly _manualAnswer = signal('');
  private readonly _manualStatus = signal<'idle' | 'loading' | 'ready' | 'submitting'>('idle');
  private readonly _manualError = signal<ApiError | null>(null);

  readonly texFile = this._texFile.asReadonly();
  readonly jobDescription = this._jobDescription.asReadonly();
  /** Every option the server offers (server-side and "use your own AI"). */
  readonly options = this._options.asReadonly();
  readonly optionsStatus = this._optionsStatus.asReadonly();
  readonly selectedOptionId = this._selectedOptionId.asReadonly();
  readonly selectedOption = computed(() => this.options().find((o) => o.id === this._selectedOptionId()) ?? null);
  readonly consent = this._consent.asReadonly();
  readonly trainingConsent = this._trainingConsent.asReadonly();
  readonly status = this._status.asReadonly();
  readonly error = this._error.asReadonly();
  readonly result = this._result.asReadonly();
  readonly accepted = this._accepted.asReadonly();
  readonly manualPrompt = this._manualPrompt.asReadonly();
  readonly manualAnswer = this._manualAnswer.asReadonly();
  readonly manualStatus = this._manualStatus.asReadonly();
  readonly manualError = this._manualError.asReadonly();
  readonly isManual = computed(() => isManualOptionId(this._selectedOptionId()));
  readonly isSubmittingAnswer = computed(() => this._manualStatus() === 'submitting');

  readonly isLoading = computed(() => this._status() === 'loading');
  readonly keptCount = computed(() => [...this._accepted().values()].filter(Boolean).length);
  readonly coverageAfter = computed(() => {
    const r = this._result();
    return r ? coverageAfter(r.requirements, r.changes, this._accepted()) : new Map();
  });
  readonly addressedAfter = computed(
    () => [...this.coverageAfter().values()].filter((s) => s !== 'GAP').length,
  );
  /** The tailored .tex with the accepted changes (equals the upload when none is accepted). */
  readonly texOutput = computed(() => {
    const r = this._result();
    return r ? assembleTex(r.document, r.changes, this._accepted()) : '';
  });
  readonly downloadName = computed(() => poweredFileName(this._texFile()?.name));

  private sub?: Subscription;
  private optionsSub?: Subscription;

  loadOptions(): void {
    this.optionsSub?.unsubscribe();
    this._optionsStatus.set('loading');
    this.optionsSub = this.optionsApi.getOptions().subscribe({
      next: (list) => {
        this._options.set(Array.isArray(list) ? list : []);
        const all = this.options();
        const current = all.find((o) => o.id === this._selectedOptionId() && o.available);
        this._selectedOptionId.set(current ? current.id : pickDefaultOption(all));
        this._optionsStatus.set('success');
      },
      error: () => {
        this._options.set([]);
        this._selectedOptionId.set(null);
        this._optionsStatus.set('error');
      },
    });
  }

  setTexFile(file: File | null): void {
    this._texFile.set(file);
  }

  setJobDescription(text: string): void {
    this._jobDescription.set(text);
  }

  selectOption(id: AnalysisOptionId): void {
    if (id === this._selectedOptionId()) return;
    this._selectedOptionId.set(id);
    this.clearManual();
    // The named recipient changed: consents must be given again.
    this._consent.set(false);
    this._trainingConsent.set(false);
  }

  setConsent(value: boolean): void {
    this._consent.set(value);
  }

  setTrainingConsent(value: boolean): void {
    this._trainingConsent.set(value);
  }

  /** Runs Power my CV with the selected server option; consent is required again next time. */
  run(): void {
    const file = this._texFile();
    const option = this.selectedOption();
    if (!file || !option) return;
    this.sub?.unsubscribe();
    this._status.set('loading');
    this._error.set(null);
    this._result.set(null);
    this._accepted.set(new Map());
    const training = option.requiresTrainingConsent && this._trainingConsent();
    this.sub = this.api
      .tailor(file, this._jobDescription().trim(), this._consent(), option.id, training)
      .subscribe({
        next: (result) => {
          this._result.set(result);
          this._accepted.set(new Map(result.changes.map((c) => [c.id, true])));
          this._status.set('ready');
        },
        error: (err: ApiError) => {
          this._error.set(withOptionName(err, option.id, (id) => this.optionName(id)));
          this._status.set('error');
        },
      });
    this._consent.set(false);
    this._trainingConsent.set(false);
  }

  /** Manual options: asks the server for the copy-paste prompt (no AI is called). */
  requestManualPrompt(): void {
    const file = this._texFile();
    const option = this.selectedOption();
    if (!file || !option || !isManualOptionId(option.id)) return;
    this.sub?.unsubscribe();
    this.clearManual();
    this._manualStatus.set('loading');
    this.sub = this.api.manualPrompt(file, this._jobDescription().trim(), this._consent(), option.id).subscribe({
      next: (prompt) => {
        this._manualPrompt.set(prompt);
        this._manualStatus.set('ready');
      },
      error: (err: ApiError) => {
        this._manualError.set(withOptionName(err, option.id, (id) => this.optionName(id)));
        this._manualStatus.set('idle');
      },
    });
    this._consent.set(false);
    this._trainingConsent.set(false);
  }

  setManualAnswer(answer: string): void {
    this._manualAnswer.set(answer);
  }

  /** Sends the pasted answer with the source; on success the review is ready (onDone runs). */
  submitManualAnswer(onDone?: () => void): void {
    const prompt = this._manualPrompt();
    const option = this._selectedOptionId();
    if (!prompt || !isManualOptionId(option) || this._manualStatus() === 'submitting') return;
    this.sub?.unsubscribe();
    this._manualStatus.set('submitting');
    this._manualError.set(null);
    this.sub = this.api
      .manualResult({ option, texSource: prompt.texSource, answer: this._manualAnswer() })
      .subscribe({
        next: (result) => {
          this._result.set(result);
          this._accepted.set(new Map(result.changes.map((c) => [c.id, true])));
          this._error.set(null);
          this._status.set('ready');
          this._manualStatus.set('ready');
          onDone?.();
        },
        error: (err: ApiError) => {
          this._manualError.set(withOptionName(err, option, (id) => this.optionName(id)));
          this._manualStatus.set('ready');
        },
      });
  }

  clearManualError(): void {
    this._manualError.set(null);
  }

  setAccepted(changeId: string, value: boolean): void {
    this._accepted.update((m) => new Map(m).set(changeId, value));
  }

  setAllAccepted(value: boolean): void {
    this._accepted.update((m) => new Map([...m.keys()].map((k) => [k, value])));
  }

  clearError(): void {
    this._error.set(null);
    if (this._status() === 'error') this._status.set('idle');
  }

  /** Clears everything (file, job, result) — nothing is kept. */
  reset(): void {
    this.sub?.unsubscribe();
    this._texFile.set(null);
    this._jobDescription.set('');
    this._consent.set(false);
    this._trainingConsent.set(false);
    this._status.set('idle');
    this._error.set(null);
    this._result.set(null);
    this._accepted.set(new Map());
    this.clearManual();
  }

  private clearManual(): void {
    this._manualPrompt.set(null);
    this._manualAnswer.set('');
    this._manualStatus.set('idle');
    this._manualError.set(null);
  }

  private optionName(id: string | undefined): string | undefined {
    return this._options().find((o) => o.id === id)?.name;
  }
}
