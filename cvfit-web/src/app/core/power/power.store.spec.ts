import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { AnalysisOption } from '../api.models';
import { ApiService } from '../api.service';
import { toApiError } from '../error-messages';
import { POWER_ORIGINAL_TEX, POWER_RESULT } from '../../testing/power-fixtures';
import { PowerApiService } from './power-api.service';
import { PowerStore } from './power.store';

const OPTIONS: AnalysisOption[] = [
  { id: 'CLAUDE', name: 'Claude', description: 'd', kind: 'SERVER', recipient: 'Anthropic (Claude)', requiresTrainingConsent: false, available: true, isDefault: true },
  { id: 'GEMINI', name: 'Google Gemini', description: 'd', kind: 'SERVER', recipient: 'Google (Gemini)', requiresTrainingConsent: true, available: true, isDefault: false },
  { id: 'MANUAL', name: 'Use your own AI', description: 'd', kind: 'MANUAL', recipient: 'your AI', requiresTrainingConsent: false, available: true, isDefault: false },
] as AnalysisOption[];

describe('PowerStore', () => {
  let store: PowerStore;
  let tailor: jest.Mock;
  let manualPrompt: jest.Mock;
  let manualResult: jest.Mock;
  const file = new File(['x'], 'jane.tex');

  beforeEach(() => {
    tailor = jest.fn(() => of(POWER_RESULT));
    manualPrompt = jest.fn(() =>
      of({ prompt: 'p', texSource: POWER_ORIGINAL_TEX, desktopUrl: 'claude://claude.ai/new', webUrl: 'https://claude.ai/new', promptChars: 1 }),
    );
    manualResult = jest.fn(() => of(POWER_RESULT));
    TestBed.configureTestingModule({
      providers: [
        { provide: PowerApiService, useValue: { tailor, manualPrompt, manualResult } },
        { provide: ApiService, useValue: { getOptions: () => of(OPTIONS) } },
      ],
    });
    store = TestBed.inject(PowerStore);
    store.loadOptions();
    store.setTexFile(file);
    store.setJobDescription('  job text  ');
  });

  it('offers every option (server and manual) and preselects the default', () => {
    expect(store.options().map((o) => o.id)).toEqual(['CLAUDE', 'GEMINI', 'MANUAL']);
    expect(store.isManual()).toBe(false);
    expect(store.selectedOptionId()).toBe('CLAUDE');
  });

  it('runs, accepts every change and resets consent', () => {
    store.setConsent(true);
    store.run();
    expect(tailor).toHaveBeenCalledWith(file, 'job text', true, 'CLAUDE', false);
    expect(store.status()).toBe('ready');
    expect(store.keptCount()).toBe(POWER_RESULT.changes.length);
    expect(store.consent()).toBe(false);
    expect(store.downloadName()).toBe('jane-powered.tex');
  });

  it('rejecting every change gives back the original file', () => {
    store.setConsent(true);
    store.run();
    store.setAllAccepted(false);
    expect(store.texOutput()).toBe(POWER_ORIGINAL_TEX);
    expect(store.addressedAfter()).toBe(POWER_RESULT.summary.addressedBefore);
    store.setAccepted('C2', true);
    expect(store.keptCount()).toBe(1);
    expect(store.texOutput()).toContain('Docker, Git');
  });

  it('sends training consent only for options that need it; changing option clears consents', () => {
    store.setConsent(true);
    store.selectOption('GEMINI');
    expect(store.consent()).toBe(false);
    store.setConsent(true);
    store.setTrainingConsent(true);
    store.run();
    expect(tailor).toHaveBeenCalledWith(file, 'job text', true, 'GEMINI', true);
  });

  it('keeps errors with the option name', () => {
    tailor.mockReturnValue(throwError(() => toApiError('AI_UNAVAILABLE', { option: 'CLAUDE' })));
    store.setConsent(true);
    store.run();
    expect(store.status()).toBe('error');
    expect(store.error()?.code).toBe('AI_UNAVAILABLE');
    expect(store.error()?.message).toContain('Claude');
  });

  it('reset clears all data', () => {
    store.setConsent(true);
    store.run();
    store.reset();
    expect(store.result()).toBeNull();
    expect(store.texFile()).toBeNull();
    expect(store.jobDescription()).toBe('');
  });

  describe('manual flow (US3)', () => {
    beforeEach(() => {
      store.selectOption('MANUAL');
      store.setConsent(true);
    });

    it('prompt → answer → result; consent is required again', () => {
      expect(store.isManual()).toBe(true);
      store.requestManualPrompt();
      expect(manualPrompt).toHaveBeenCalledWith(file, 'job text', true, 'MANUAL');
      expect(store.manualStatus()).toBe('ready');
      expect(store.consent()).toBe(false);

      store.setManualAnswer('{"a":1}');
      const done = jest.fn();
      store.submitManualAnswer(done);
      expect(manualResult).toHaveBeenCalledWith({ option: 'MANUAL', texSource: POWER_ORIGINAL_TEX, answer: '{"a":1}' });
      expect(done).toHaveBeenCalled();
      expect(store.status()).toBe('ready');
      expect(store.keptCount()).toBe(POWER_RESULT.changes.length);
      expect(store.texOutput()).not.toBe(POWER_ORIGINAL_TEX);
    });

    it('keeps the answer and shows the error when it is rejected', () => {
      manualResult.mockReturnValueOnce(throwError(() => toApiError('MANUAL_ANSWER_INVALID')));
      store.requestManualPrompt();
      store.setManualAnswer('nope');
      const done = jest.fn();
      store.submitManualAnswer(done);
      expect(done).not.toHaveBeenCalled();
      expect(store.manualError()?.code).toBe('MANUAL_ANSWER_INVALID');
      expect(store.manualAnswer()).toBe('nope');
      expect(store.result()).toBeNull();
    });

    it('changing the option or starting over clears the prompt and answer', () => {
      store.requestManualPrompt();
      store.setManualAnswer('x');
      store.selectOption('CLAUDE');
      expect(store.manualPrompt()).toBeNull();
      expect(store.manualAnswer()).toBe('');
      store.selectOption('MANUAL');
      store.setConsent(true);
      store.requestManualPrompt();
      store.reset();
      expect(store.manualPrompt()).toBeNull();
    });
  });
});
