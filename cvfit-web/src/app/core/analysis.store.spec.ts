import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';

import { AnalysisStore, pickDefaultOption } from './analysis.store';
import { ApiService } from './api.service';
import { AnalysisOption, AnalysisResult, ApiError, IntroParagraph, ManualPrompt } from './api.models';
import { toApiError } from './error-messages';
import { makeFile, makeIntro, makeManualPrompt, makeOption, makeOptions, makeResult } from '../testing/fixtures';

describe('AnalysisStore', () => {
  let analyze$: Subject<AnalysisResult>;
  let intro$: Subject<IntroParagraph>;
  let options$: Subject<AnalysisOption[]>;
  let manualPrompt$: Subject<ManualPrompt>;
  let manualAnalysis$: Subject<AnalysisResult>;
  let manualIntroPrompt$: Subject<{ prompt: string }>;
  let manualIntro$: Subject<IntroParagraph>;
  let api: {
    analyze: jest.Mock;
    regenerateIntro: jest.Mock;
    getOptions: jest.Mock;
    createManualPrompt: jest.Mock;
    createManualAnalysis: jest.Mock;
    createManualIntroPrompt: jest.Mock;
    createManualIntro: jest.Mock;
  };
  let store: AnalysisStore;

  function configure(): void {
    analyze$ = new Subject();
    intro$ = new Subject();
    options$ = new Subject();
    manualPrompt$ = new Subject();
    manualAnalysis$ = new Subject();
    manualIntroPrompt$ = new Subject();
    manualIntro$ = new Subject();
    api = {
      analyze: jest.fn(() => analyze$),
      regenerateIntro: jest.fn(() => intro$),
      getOptions: jest.fn(() => options$),
      createManualPrompt: jest.fn(() => manualPrompt$),
      createManualAnalysis: jest.fn(() => manualAnalysis$),
      createManualIntroPrompt: jest.fn(() => manualIntroPrompt$),
      createManualIntro: jest.fn(() => manualIntro$),
    };
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: api }] });
    store = TestBed.inject(AnalysisStore);
  }

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    configure();
  });

  it('starts idle with no result', () => {
    expect(store.status()).toBe('idle');
    expect(store.result()).toBeNull();
    expect(store.error()).toBeNull();
    expect(store.introOptions()).toEqual({ tone: 'FORMAL', lines: 4, language: 'EN', format: 'EMAIL_OPENER' });
  });

  it('transitions idle → loading → success', () => {
    const file = makeFile();
    store.analyze(file, 'JD', true);
    expect(store.status()).toBe('loading');
    expect(api.analyze).toHaveBeenCalledWith(file, 'JD', true, expect.objectContaining({ tone: 'FORMAL' }), {});

    const result = makeResult();
    analyze$.next(result);
    expect(store.status()).toBe('success');
    expect(store.result()).toEqual(result);
    // intro options reflect the options used for the returned intro
    expect(store.introOptions().lines).toBe(2);
  });

  it('transitions loading → error and keeps no partial result', () => {
    store.analyze(makeFile(), 'JD', true);
    const err = toApiError('AI_INVALID_OUTPUT', { status: 502 });
    analyze$.error(err);
    expect(store.status()).toBe('error');
    expect(store.error()).toEqual(err);
    expect(store.result()).toBeNull();
  });

  it('refuses to analyze without consent and does not call the API', () => {
    store.analyze(makeFile(), 'JD', false);
    expect(api.analyze).not.toHaveBeenCalled();
    expect(store.status()).toBe('error');
    expect(store.error()?.code).toBe('CONSENT_REQUIRED');
  });

  it('never writes to Web Storage', () => {
    const setItem = jest.spyOn(Storage.prototype, 'setItem');
    store.analyze(makeFile(), 'JD', true);
    analyze$.next(makeResult());
    store.setIntroOptions({ tone: 'FRIENDLY' });
    store.regenerateIntro();
    intro$.next(makeIntro({ text: 'New' }));
    store.reset();

    expect(setItem).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    setItem.mockRestore();
  });

  describe('regenerateIntro()', () => {
    beforeEach(() => {
      store.analyze(makeFile(), 'JD', true);
      analyze$.next(makeResult());
      api.analyze.mockClear();
    });

    it('posts the held profiles and selected options without re-running analyze', () => {
      const before = store.result()!;
      store.setIntroOptions({ tone: 'CONFIDENT', language: 'AR' });
      store.regenerateIntro();

      expect(store.introStatus()).toBe('loading');
      expect(api.analyze).not.toHaveBeenCalled();
      expect(api.regenerateIntro).toHaveBeenCalledWith(
        before.candidateProfile,
        before.jobProfile,
        { tone: 'CONFIDENT', lines: 2, language: 'AR', format: 'EMAIL_OPENER' },
        { option: 'CLAUDE' },
      );
    });

    it('replaces only the intro on success', () => {
      const before = store.result()!;
      store.regenerateIntro();
      const newIntro = makeIntro({ text: 'مرحبا', options: { tone: 'FORMAL', lines: 2, language: 'AR', format: 'EMAIL_OPENER' } });
      intro$.next(newIntro);

      const after = store.result()!;
      expect(store.introStatus()).toBe('success');
      expect(after.intro).toEqual(newIntro);
      const { intro: _a, ...restAfter } = after;
      const { intro: _b, ...restBefore } = before;
      expect(restAfter).toEqual(restBefore);
      expect(after.matched).toBe(before.matched);
      expect(after.breakdown).toBe(before.breakdown);
      expect(store.status()).toBe('success');
    });

    it('keeps the previous intro and match results on error', () => {
      const before = store.result()!;
      store.regenerateIntro();
      const err: ApiError = toApiError('RATE_LIMITED', { retryAfterSeconds: 20, status: 429 });
      intro$.error(err);

      expect(store.introStatus()).toBe('error');
      expect(store.introError()).toEqual(err);
      expect(store.result()).toBe(before);
      expect(store.status()).toBe('success');
      expect(store.error()).toBeNull();
    });
  });

  it('reset() clears everything', () => {
    store.analyze(makeFile(), 'JD', true);
    analyze$.next(makeResult());
    store.setIntroOptions({ tone: 'FRIENDLY' });
    store.reset();
    expect(store.status()).toBe('idle');
    expect(store.result()).toBeNull();
    expect(store.introOptions().tone).toBe('FORMAL');
  });

  it('a new store instance (page refresh) has no prior result', () => {
    store.analyze(makeFile(), 'JD', true);
    analyze$.next(makeResult());
    expect(store.result()).not.toBeNull();

    TestBed.resetTestingModule();
    configure();
    expect(store.status()).toBe('idle');
    expect(store.result()).toBeNull();
  });

  describe('analysis options', () => {
    function loadOptions(list: AnalysisOption[] = makeOptions()): void {
      store.loadOptions();
      options$.next(list);
    }

    it('loads options and preselects the available default', () => {
      store.loadOptions();
      expect(store.optionsStatus()).toBe('loading');
      options$.next(makeOptions());
      expect(store.optionsStatus()).toBe('success');
      expect(store.options().length).toBe(5);
      expect(store.selectedOptionId()).toBe('CLAUDE');
      expect(store.selectedOption()?.name).toBe('Claude');
    });

    it('preselects the first available option when the default is unavailable', () => {
      expect(
        pickDefaultOption([
          makeOption({ id: 'LOCAL', isDefault: true, available: false }),
          makeOption({ id: 'MANUAL', kind: 'MANUAL' }),
        ]),
      ).toBe('MANUAL');
      expect(pickDefaultOption([makeOption({ available: false })])).toBeNull();
    });

    it('records an error when options cannot be loaded', () => {
      store.loadOptions();
      options$.error(toApiError('NETWORK_ERROR', { status: 0 }));
      expect(store.optionsStatus()).toBe('error');
      expect(store.optionsError()?.code).toBe('NETWORK_ERROR');
      expect(store.selectedOption()).toBeNull();
    });

    it('ignores selecting an unavailable option', () => {
      loadOptions();
      store.selectOption('LOCAL');
      expect(store.selectedOptionId()).toBe('CLAUDE');
      store.selectOption('GEMINI');
      expect(store.selectedOptionId()).toBe('GEMINI');
    });

    it('sends the selected option with analyze and records it for regeneration', () => {
      loadOptions();
      const file = makeFile();
      store.analyze(file, 'JD', true);
      expect(api.analyze).toHaveBeenCalledWith(file, 'JD', true, expect.any(Object), { option: 'CLAUDE' });
      analyze$.next(makeResult({ option: 'CLAUDE' }));
      expect(store.resultOptionName()).toBe('Claude');
    });

    it('refuses an option that needs training consent without it (no API call)', () => {
      loadOptions();
      store.selectOption('GEMINI');
      store.analyze(makeFile(), 'JD', true, false);
      expect(api.analyze).not.toHaveBeenCalled();
      expect(store.error()?.code).toBe('TRAINING_CONSENT_REQUIRED');
    });

    it('sends trainingConsent for analyze and regenerate when given', () => {
      loadOptions();
      store.selectOption('GEMINI');
      store.analyze(makeFile(), 'JD', true, true);
      expect(api.analyze.mock.calls[0][4]).toEqual({ option: 'GEMINI', trainingConsent: true });
      analyze$.next(makeResult({ option: 'GEMINI' }));
      store.regenerateIntro();
      expect(api.regenerateIntro.mock.calls[0][3]).toEqual({ option: 'GEMINI', trainingConsent: true });
    });

    it('does not send trainingConsent for options that do not need it', () => {
      loadOptions();
      store.analyze(makeFile(), 'JD', true, true);
      expect(api.analyze.mock.calls[0][4]).toEqual({ option: 'CLAUDE' });
    });

    it('names the failed option in AI_UNAVAILABLE errors (FR-012)', () => {
      loadOptions();
      store.selectOption('GEMINI');
      store.analyze(makeFile(), 'JD', true, true);
      analyze$.error(toApiError('AI_UNAVAILABLE', { status: 503 }));
      expect(store.error()?.message).toBe('Google Gemini is busy or over its limit right now.');
      expect(store.error()?.nextStep).toContain('Choose another option');
    });

    it('prefers the option reported by the server', () => {
      loadOptions();
      store.analyze(makeFile(), 'JD', true);
      analyze$.error(toApiError('AI_INVALID_OUTPUT', { status: 502, option: 'LOCAL' }));
      expect(store.error()?.message).toContain('Local model');
    });
  });

  describe('manual flow', () => {
    beforeEach(() => {
      store.loadOptions();
      options$.next(makeOptions());
      store.selectOption('MANUAL');
    });

    it('creates the prompt with the selected manual option and intro options, without analyze', () => {
      const file = makeFile();
      store.createManualPrompt(file, 'JD', true);
      expect(store.manualStatus()).toBe('preparing');
      expect(store.isBusy()).toBe(true);
      expect(api.analyze).not.toHaveBeenCalled();
      expect(api.createManualPrompt).toHaveBeenCalledWith(file, 'JD', true, 'MANUAL', {
        tone: 'FORMAL',
        lines: 4,
        language: 'EN',
        format: 'EMAIL_OPENER',
      });
      const prompt = makeManualPrompt();
      manualPrompt$.next(prompt);
      expect(store.manualStatus()).toBe('ready');
      expect(store.manualPrompt()).toEqual(prompt);
      expect(store.manualOption()).toBe('MANUAL');
    });

    it('refuses without consent', () => {
      store.createManualPrompt(makeFile(), 'JD', false);
      expect(api.createManualPrompt).not.toHaveBeenCalled();
      expect(store.error()?.code).toBe('CONSENT_REQUIRED');
    });

    it('shows prompt-creation errors as a form error', () => {
      store.createManualPrompt(makeFile(), 'JD', true);
      manualPrompt$.error(toApiError('EMPTY_CV_TEXT', { status: 422 }));
      expect(store.status()).toBe('error');
      expect(store.error()?.code).toBe('EMPTY_CV_TEXT');
      expect(store.manualPrompt()).toBeNull();
      expect(store.manualStatus()).toBe('idle');
    });

    it('submits the answer with cvText from memory and shows normal results', () => {
      const prompt = makeManualPrompt();
      store.createManualPrompt(makeFile(), 'JD', true);
      manualPrompt$.next(prompt);

      store.submitManualAnswer('{"x":1}');
      expect(store.manualStatus()).toBe('submitting');
      expect(api.createManualAnalysis).toHaveBeenCalledWith({
        option: 'MANUAL',
        cvText: prompt.cvText,
        introOptions: prompt.introOptions,
        answer: '{"x":1}',
      });

      const result = makeResult({ option: 'MANUAL', unverifiedCitations: 2 });
      manualAnalysis$.next(result);
      expect(store.status()).toBe('success');
      expect(store.result()).toEqual(result);
      expect(store.isManualResult()).toBe(true);
      expect(store.resultOptionName()).toBe('Use your own AI');
      // The prompt and CV text are discarded once results are shown.
      expect(store.manualPrompt()).toBeNull();
    });

    it('keeps the user on the step when the answer is invalid', () => {
      store.createManualPrompt(makeFile(), 'JD', true);
      manualPrompt$.next(makeManualPrompt());
      store.submitManualAnswer('not json');
      manualAnalysis$.error(toApiError('MANUAL_ANSWER_INVALID', { status: 422, reason: 'NOT_JSON' }));

      expect(store.manualStatus()).toBe('ready');
      expect(store.manualPrompt()).not.toBeNull();
      expect(store.manualError()?.nextStep).toContain('opening { and closing }');
      expect(store.result()).toBeNull();
      expect(store.status()).toBe('idle');
    });

    it('cancelManual() and reset() discard the prompt and CV text', () => {
      store.createManualPrompt(makeFile(), 'JD', true);
      manualPrompt$.next(makeManualPrompt());
      store.cancelManual();
      expect(store.manualPrompt()).toBeNull();

      store.createManualPrompt(makeFile(), 'JD', true);
      manualPrompt$.next(makeManualPrompt());
      store.submitManualAnswer('x');
      manualAnalysis$.error(toApiError('MANUAL_ANSWER_EMPTY', { status: 400 }));
      store.reset();
      expect(store.manualPrompt()).toBeNull();
      expect(store.manualError()).toBeNull();
      expect(store.manualStatus()).toBe('idle');
      expect(store.manualOption()).toBeNull();
    });

    it('never writes the CV text or answer to Web Storage', () => {
      const setItem = jest.spyOn(Storage.prototype, 'setItem');
      store.createManualPrompt(makeFile(), 'JD', true);
      manualPrompt$.next(makeManualPrompt());
      store.submitManualAnswer('{"a":1}');
      manualAnalysis$.next(makeResult({ option: 'MANUAL' }));
      store.regenerateIntro();
      manualIntroPrompt$.next({ prompt: 'intro prompt' });
      store.submitManualIntro('{"text":"x"}');
      manualIntro$.next(makeIntro({ text: 'x' }));

      expect(setItem).not.toHaveBeenCalled();
      expect(localStorage.length).toBe(0);
      expect(sessionStorage.length).toBe(0);
      setItem.mockRestore();
    });

    it('regenerates a manual result through the copy/paste intro flow', () => {
      store.createManualPrompt(makeFile(), 'JD', true);
      manualPrompt$.next(makeManualPrompt());
      store.submitManualAnswer('{}');
      const result = makeResult({ option: 'MANUAL' });
      manualAnalysis$.next(result);

      store.setIntroOptions({ tone: 'FRIENDLY' });
      store.regenerateIntro();
      expect(api.regenerateIntro).not.toHaveBeenCalled();
      expect(api.createManualIntroPrompt).toHaveBeenCalledWith(
        result.candidateProfile,
        result.jobProfile,
        expect.objectContaining({ tone: 'FRIENDLY' }),
      );
      manualIntroPrompt$.next({ prompt: 'Write an intro…' });
      expect(store.manualIntroPrompt()).toBe('Write an intro…');

      store.submitManualIntro('{"text":"New intro"}');
      expect(api.createManualIntro).toHaveBeenCalledWith('{"text":"New intro"}', expect.objectContaining({ tone: 'FRIENDLY' }));
      const intro = makeIntro({ text: 'New intro' });
      manualIntro$.next(intro);
      expect(store.result()!.intro).toEqual(intro);
      expect(store.result()!.matched).toBe(result.matched);
      expect(store.manualIntroPrompt()).toBeNull();
    });

    it('editing the CV or job description after the prompt was created discards prompt and answer (003 FR-005)', () => {
      store.setCvFile(makeFile());
      store.setJobDescription('a'.repeat(150));
      store.createManualPrompt(store.cvFile()!, store.jobDescription(), true);
      manualPrompt$.next(makeManualPrompt());
      store.setManualAnswer('{"partial": true}');
      expect(store.manualPrompt()).not.toBeNull();

      store.setJobDescription('b'.repeat(150));
      expect(store.manualPrompt()).toBeNull();
      expect(store.manualAnswer()).toBe('');
      expect(store.manualStatus()).toBe('idle');

      store.createManualPrompt(store.cvFile()!, store.jobDescription(), true);
      manualPrompt$.next(makeManualPrompt());
      store.setManualAnswer('{}');
      store.setCvFile(makeFile('other.pdf'));
      expect(store.manualPrompt()).toBeNull();
      expect(store.manualAnswer()).toBe('');
    });
  });

  describe('wizard inputs (003)', () => {
    it('holds file, job description and consents in memory and reset() clears them', () => {
      const file = makeFile();
      store.setCvFile(file);
      store.setJobDescription('Job');
      store.setConsent(true);
      store.setTrainingConsent(true);
      expect(store.cvFile()).toBe(file);
      expect(store.jobDescription()).toBe('Job');
      expect(store.consent()).toBe(true);
      expect(store.trainingConsent()).toBe(true);

      store.reset();
      expect(store.cvFile()).toBeNull();
      expect(store.jobDescription()).toBe('');
      expect(store.consent()).toBe(false);
      expect(store.trainingConsent()).toBe(false);
    });

    it('keeps the CV, job description and consents out of Web Storage', () => {
      const setItem = jest.spyOn(Storage.prototype, 'setItem');
      store.setCvFile(makeFile());
      store.setJobDescription('a'.repeat(150));
      store.setConsent(true);
      store.setManualAnswer('{}');
      expect(setItem).not.toHaveBeenCalled();
      expect(localStorage.length).toBe(0);
      setItem.mockRestore();
    });
  });
});
