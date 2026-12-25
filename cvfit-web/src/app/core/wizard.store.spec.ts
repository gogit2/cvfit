import { ApiKeyStore } from './api-key.store';
import { TestBed } from '@angular/core/testing';
import { Subject, of } from 'rxjs';

import { AnalysisStore } from './analysis.store';
import { AnalysisResult, ManualPrompt } from './api.models';
import { ApiService } from './api.service';
import { toApiError } from './error-messages';
import { WizardStep, WizardStore, fixActionLabel, stepForError } from './wizard.store';
import { makeFile, makeManualPrompt, makeOptions, makeResult, validJobDescription } from '../testing/fixtures';

describe('WizardStore', () => {
  let wizard: WizardStore;
  let store: AnalysisStore;
  let analyze$: Subject<AnalysisResult>;
  let manualPrompt$: Subject<ManualPrompt>;
  let manualAnalysis$: Subject<AnalysisResult>;
  let api: Record<string, jest.Mock>;

  beforeEach(() => {
    analyze$ = new Subject();
    manualPrompt$ = new Subject();
    manualAnalysis$ = new Subject();
    api = {
      analyze: jest.fn(() => analyze$),
      getOptions: jest.fn(() => of(makeOptions())),
      createManualPrompt: jest.fn(() => manualPrompt$),
      createManualAnalysis: jest.fn(() => manualAnalysis$),
      regenerateIntro: jest.fn(),
    };
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: api }] });
    wizard = TestBed.inject(WizardStore);
    store = TestBed.inject(AnalysisStore);
    store.loadOptions();
  });

  function fillInputs(): void {
    store.setCvFile(makeFile('cv.pdf'));
    store.setJobDescription(validJobDescription(150));
  }

  function toOptionStep(): void {
    wizard.start();
    fillInputs();
    wizard.next();
    wizard.next();
    expect(wizard.current()).toBe(WizardStep.OPTION);
  }

  it('starts on the hero and "Get started" opens the upload step', () => {
    expect(wizard.current()).toBe(WizardStep.HERO);
    wizard.start();
    expect(wizard.current()).toBe(WizardStep.UPLOAD);
  });

  it('shows four steps for a server option and inserts "Run with your AI" for a manual option', () => {
    expect(wizard.visibleSteps()).toEqual([WizardStep.UPLOAD, WizardStep.JOB, WizardStep.OPTION, WizardStep.RESULTS]);
    store.selectOption('MANUAL');
    expect(wizard.visibleSteps()).toEqual([
      WizardStep.UPLOAD,
      WizardStep.JOB,
      WizardStep.OPTION,
      WizardStep.RUN_WITH_AI,
      WizardStep.RESULTS,
    ]);
  });

  it('blocks Next until the current step is valid', () => {
    wizard.start();
    expect(wizard.canProceed()).toBe(false);
    wizard.next();
    expect(wizard.current()).toBe(WizardStep.UPLOAD);

    store.setCvFile(makeFile('cv.txt', 100, 'text/plain'));
    expect(wizard.canProceed()).toBe(false);
    store.setCvFile(makeFile('big.pdf', 5 * 1024 * 1024 + 1));
    expect(wizard.canProceed()).toBe(false);
    store.setCvFile(makeFile('cv.pdf'));
    expect(wizard.canProceed()).toBe(true);
    wizard.next();
    expect(wizard.current()).toBe(WizardStep.JOB);

    store.setJobDescription('a'.repeat(99));
    expect(wizard.canProceed()).toBe(false);
    store.setJobDescription('a'.repeat(15001));
    expect(wizard.canProceed()).toBe(false);
    store.setJobDescription('a'.repeat(100));
    expect(wizard.canProceed()).toBe(true);
  });

  it('requires the user key on the option step', () => {
    toOptionStep();
    TestBed.inject(ApiService).getOptions = () => of(makeOptions().map((o) => ({ ...o, requiresApiKey: o.id === 'CLAUDE' })));
    store.loadOptions();
    store.setConsent(true);
    expect(wizard.canSubmit()).toBe(false);
    TestBed.inject(ApiKeyStore).set('CLAUDE', 'sk-ant-test-123');
    expect(wizard.canSubmit()).toBe(true);
  });

  it('requires consent (and training consent when needed) on the option step', () => {
    toOptionStep();
    expect(wizard.canSubmit()).toBe(false);
    store.setConsent(true);
    expect(wizard.canSubmit()).toBe(true);
    store.selectOption('GEMINI');
    expect(wizard.canSubmit()).toBe(false);
    store.setTrainingConsent(true);
    expect(wizard.canSubmit()).toBe(true);
  });

  it('ignores goTo for future steps and allows completed ones', () => {
    wizard.start();
    wizard.goTo(WizardStep.OPTION);
    expect(wizard.current()).toBe(WizardStep.UPLOAD);
    fillInputs();
    wizard.goTo(WizardStep.JOB); // not yet moved past UPLOAD
    expect(wizard.current()).toBe(WizardStep.UPLOAD);
    wizard.next();
    wizard.next();
    expect(wizard.completed().has(WizardStep.UPLOAD)).toBe(true);
    wizard.goTo(WizardStep.UPLOAD);
    expect(wizard.current()).toBe(WizardStep.UPLOAD);
    wizard.goTo(WizardStep.OPTION);
    expect(wizard.current()).toBe(WizardStep.OPTION);
    wizard.goTo(WizardStep.RESULTS);
    expect(wizard.current()).toBe(WizardStep.OPTION);
  });

  it('Back keeps file, job description and option', () => {
    toOptionStep();
    store.selectOption('GEMINI');
    const file = store.cvFile();
    wizard.back();
    expect(wizard.current()).toBe(WizardStep.JOB);
    wizard.back();
    expect(wizard.current()).toBe(WizardStep.UPLOAD);
    wizard.back();
    expect(wizard.current()).toBe(WizardStep.UPLOAD);
    expect(store.cvFile()).toBe(file);
    expect(store.jobDescription()).toBe(validJobDescription(150));
    expect(store.selectedOptionId()).toBe('GEMINI');
  });

  it('submits a server analysis, opens results, resets consent and disables navigation while busy', () => {
    toOptionStep();
    store.setConsent(true);
    wizard.submit();
    expect(api['analyze']).toHaveBeenCalledWith(
      store.cvFile(),
      validJobDescription(150),
      true,
      expect.anything(),
      { option: 'CLAUDE' },
    );
    expect(wizard.current()).toBe(WizardStep.RESULTS);
    expect(store.consent()).toBe(false);
    expect(wizard.busy()).toBe(true);
    wizard.back();
    wizard.goTo(WizardStep.UPLOAD);
    expect(wizard.current()).toBe(WizardStep.RESULTS);

    analyze$.next(makeResult());
    expect(wizard.busy()).toBe(false);
    wizard.goTo(WizardStep.OPTION);
    expect(wizard.current()).toBe(WizardStep.OPTION);
    expect(wizard.reachable().has(WizardStep.RESULTS)).toBe(true);
    wizard.goTo(WizardStep.RESULTS);
    expect(wizard.current()).toBe(WizardStep.RESULTS);
  });

  it('manual option: Create prompt → Run with your AI → results', () => {
    toOptionStep();
    store.selectOption('MANUAL');
    store.setConsent(true);
    wizard.submit();
    expect(api['createManualPrompt']).toHaveBeenCalled();
    expect(api['analyze']).not.toHaveBeenCalled();
    expect(wizard.current()).toBe(WizardStep.OPTION);

    manualPrompt$.next(makeManualPrompt());
    TestBed.tick();
    expect(wizard.current()).toBe(WizardStep.RUN_WITH_AI);

    expect(wizard.canProceed()).toBe(false);
    store.setManualAnswer('{}');
    expect(wizard.canProceed()).toBe(true);
    store.submitManualAnswer('{}');
    manualAnalysis$.next(makeResult({ option: 'MANUAL' }));
    TestBed.tick();
    expect(wizard.current()).toBe(WizardStep.RESULTS);
  });

  it('manual option: editing the job description after the prompt clears it (FR-005)', () => {
    toOptionStep();
    store.selectOption('MANUAL');
    store.setConsent(true);
    wizard.submit();
    manualPrompt$.next(makeManualPrompt());
    TestBed.tick();
    expect(wizard.reachable().has(WizardStep.RUN_WITH_AI)).toBe(false); // current
    wizard.goTo(WizardStep.JOB);
    expect(wizard.current()).toBe(WizardStep.JOB);
    expect(wizard.reachable().has(WizardStep.RUN_WITH_AI)).toBe(true);
    store.setJobDescription(validJobDescription(160));
    expect(store.manualPrompt()).toBeNull();
    expect(wizard.reachable().has(WizardStep.RUN_WITH_AI)).toBe(false);
    expect(wizard.completed().has(WizardStep.OPTION)).toBe(false); // consent needed again
  });

  it('manual "Start over" inside the run step returns to the option step', () => {
    toOptionStep();
    store.selectOption('MANUAL');
    store.setConsent(true);
    wizard.submit();
    manualPrompt$.next(makeManualPrompt());
    TestBed.tick();
    store.cancelManual();
    TestBed.tick();
    expect(wizard.current()).toBe(WizardStep.OPTION);
  });

  it('maps errors to the step that fixes them (research R4)', () => {
    const table: [string, WizardStep | null][] = [
      ['CV_FILE_MISSING', WizardStep.UPLOAD],
      ['FILE_TOO_LARGE', WizardStep.UPLOAD],
      ['UNSUPPORTED_FORMAT', WizardStep.UPLOAD],
      ['UNREADABLE_FILE', WizardStep.UPLOAD],
      ['EMPTY_CV_TEXT', WizardStep.UPLOAD],
      ['JOB_DESCRIPTION_EMPTY', WizardStep.JOB],
      ['JOB_DESCRIPTION_TOO_SHORT', WizardStep.JOB],
      ['JOB_DESCRIPTION_TOO_LONG', WizardStep.JOB],
      ['CONSENT_REQUIRED', WizardStep.OPTION],
      ['TRAINING_CONSENT_REQUIRED', WizardStep.OPTION],
      ['OPTION_NOT_ENABLED', WizardStep.OPTION],
      ['AI_UNAVAILABLE', WizardStep.OPTION],
      ['AI_INVALID_OUTPUT', WizardStep.OPTION],
      ['RATE_LIMITED', WizardStep.OPTION],
      ['API_KEY_INVALID', WizardStep.OPTION],
      ['AI_ACCOUNT_LIMIT', WizardStep.OPTION],
      ['MANUAL_ANSWER_EMPTY', WizardStep.RUN_WITH_AI],
      ['MANUAL_ANSWER_TOO_LONG', WizardStep.RUN_WITH_AI],
      ['MANUAL_ANSWER_INVALID', WizardStep.RUN_WITH_AI],
      ['NETWORK_ERROR', null],
      ['UNKNOWN_ERROR', null],
    ];
    for (const [code, step] of table) {
      expect([code, stepForError(code)]).toEqual([code, step]);
      expect(wizard.stepForError(code)).toBe(step);
    }
    expect(fixActionLabel(WizardStep.OPTION)).toBe('Choose another option');
    expect(fixActionLabel(WizardStep.JOB)).toBe('Fix this');
    expect(fixActionLabel(WizardStep.OPTION, 'API_KEY_INVALID')).toBe('Change the key');
    expect(fixActionLabel(null)).toBeNull();
  });

  it('"Fix this" opens the mapped step after a failed analysis', () => {
    toOptionStep();
    store.setConsent(true);
    wizard.submit();
    analyze$.error(toApiError('JOB_DESCRIPTION_TOO_SHORT', { status: 400 }));
    expect(wizard.hasOutcome()).toBe(true);
    wizard.openForFix(wizard.stepForError(store.error()!.code)!);
    expect(wizard.current()).toBe(WizardStep.JOB);
  });

  it('startOver clears the store and returns to the upload step', () => {
    toOptionStep();
    store.setConsent(true);
    wizard.submit();
    analyze$.next(makeResult());
    wizard.startOver();
    expect(wizard.current()).toBe(WizardStep.UPLOAD);
    expect(store.result()).toBeNull();
    expect(store.cvFile()).toBeNull();
    expect(store.jobDescription()).toBe('');
    expect(wizard.completed().size).toBe(0);
    expect(wizard.reachable().size).toBe(0);
  });
});
