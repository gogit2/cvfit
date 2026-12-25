import { ApiKeyStore } from '../../core/api-key.store';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { axe } from 'jest-axe';

import { ApiService } from '../../core/api.service';
import { toApiError } from '../../core/error-messages';
import { PowerApiService } from '../../core/power/power-api.service';
import { JobHandoffService } from '../../core/job-handoff.service';
import { PowerManualPrompt, PowerResult } from '../../core/power/power.models';
import { PowerStore } from '../../core/power/power.store';
import { makeOptions, validJobDescription } from '../../testing/fixtures';
import { POWER_ORIGINAL_TEX, POWER_RESULT } from '../../testing/power-fixtures';
import { PowerStep, PowerWizardComponent, powerStepForError } from './power-wizard.component';

describe('PowerWizardComponent', () => {
  let fixture: ComponentFixture<PowerWizardComponent>;
  let el: HTMLElement;
  let store: PowerStore;
  let result$: Subject<PowerResult>;
  let tailor: jest.Mock;
  let prompt$: Subject<PowerManualPrompt>;
  let manualResult$: Subject<PowerResult>;
  let manualPrompt: jest.Mock;
  let manualResult: jest.Mock;
  const PROMPT: PowerManualPrompt = {
    prompt: 'You are CVFit... <segments>[...]</segments>',
    texSource: POWER_ORIGINAL_TEX,
    desktopUrl: 'claude://claude.ai/new?q=abc',
    webUrl: 'https://claude.ai/new',
    promptChars: 44,
  };

  const q = (id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`);
  const texFile = new File(['\\section{Experience}'], 'cv.tex');

  beforeEach(async () => {
    result$ = new Subject<PowerResult>();
    tailor = jest.fn(() => result$);
    prompt$ = new Subject<PowerManualPrompt>();
    manualResult$ = new Subject<PowerResult>();
    manualPrompt = jest.fn(() => prompt$);
    manualResult = jest.fn(() => manualResult$);
    await TestBed.configureTestingModule({
      imports: [PowerWizardComponent],
      providers: [
        provideRouter([]),
        { provide: ApiService, useValue: { getOptions: () => of(makeOptions()) } },
        { provide: PowerApiService, useValue: { tailor, manualPrompt, manualResult } },
      ],
    }).compileComponents();
    store = TestBed.inject(PowerStore);
    fixture = TestBed.createComponent(PowerWizardComponent);
    el = fixture.nativeElement;
    await fixture.whenStable();
  });

  async function click(id: string): Promise<void> {
    q(id)!.click();
    await fixture.whenStable();
  }

  it('walks Upload → Job → Option and runs, then shows the review', async () => {
    expect(q('power-step-upload')).not.toBeNull();
    expect((q('power-next') as HTMLButtonElement).disabled).toBe(true);

    store.setTexFile(texFile);
    await fixture.whenStable();
    await click('power-next');
    expect(q('power-step-job')).not.toBeNull();

    store.setJobDescription(validJobDescription(150));
    await fixture.whenStable();
    await click('power-next');
    expect(q('power-step-option')).not.toBeNull();
    expect(el.textContent).toContain('never your header');
    expect((q('power-run') as HTMLButtonElement).disabled).toBe(true);

    el.querySelector<HTMLInputElement>('[data-testid="power-consent"] input')!.click();
    await fixture.whenStable();
    await click('power-run');
    expect(tailor).toHaveBeenCalledWith(texFile, validJobDescription(150).trim(), true, 'CLAUDE', false);
    expect(q('power-step-review')).not.toBeNull();
    expect(el.querySelector('[role="status"]')).not.toBeNull();

    result$.next(POWER_RESULT);
    result$.complete();
    await fixture.whenStable();
    expect(q('power-kept')!.textContent).toContain('4 / 4');
    expect(q('power-download')!.textContent).toContain('cv-powered.tex');
  });

  it('cannot run without the user key', async () => {
    TestBed.inject(ApiService).getOptions = () => of(makeOptions().map((o) => ({ ...o, requiresApiKey: o.id === 'CLAUDE' })));
    store.loadOptions();
    store.setTexFile(texFile);
    store.setJobDescription(validJobDescription(150));
    store.setConsent(true);
    await fixture.whenStable();
    await click('power-next');
    await click('power-next');
    const run = q('power-run') as HTMLButtonElement;
    expect(run.disabled).toBe(true);
    TestBed.inject(ApiKeyStore).set('CLAUDE', 'sk-ant-test-123');
    await fixture.whenStable();
    expect(run.disabled).toBe(false);
  });

  it('maps errors to the step that fixes them', () => {
    expect(powerStepForError('NOT_LATEX')).toBe(PowerStep.UPLOAD);
    expect(powerStepForError('LATEX_UNSAFE_TO_EDIT')).toBe(PowerStep.UPLOAD);
    expect(powerStepForError('JOB_DESCRIPTION_TOO_SHORT')).toBe(PowerStep.JOB);
    expect(powerStepForError('AI_UNAVAILABLE')).toBe(PowerStep.OPTION);
    expect(powerStepForError('NETWORK_ERROR')).toBeNull();
  });

  it('"Fix this" on a LaTeX error opens the upload step', async () => {
    tailor.mockReturnValue(throwError(() => toApiError('NOT_LATEX')));
    store.setTexFile(texFile);
    store.setJobDescription(validJobDescription(150));
    store.setConsent(true);
    fixture.componentInstance.current.set(PowerStep.OPTION);
    await fixture.whenStable();
    await click('power-run');
    expect(el.textContent).toContain("isn't a LaTeX CV");
    el.querySelector<HTMLButtonElement>('app-error-banner button')!.click();
    await fixture.whenStable();
    expect(q('power-step-upload')).not.toBeNull();
  });

  it('has no axe violations on the upload step', async () => {
    expect(await axe(el)).toHaveNoViolations();
  });

  describe('manual options (US3)', () => {
    async function toManualStep(option: 'MANUAL' | 'OPEN_IN_CLAUDE' = 'MANUAL'): Promise<void> {
      store.setTexFile(texFile);
      store.setJobDescription(validJobDescription(150));
      fixture.componentInstance.current.set(PowerStep.OPTION);
      await fixture.whenStable();
      el.querySelector<HTMLInputElement>(`[data-option="${option}"] input[type="radio"]`)!.click();
      await fixture.whenStable();
      el.querySelector<HTMLInputElement>('[data-testid="power-consent"] input')!.click();
      await fixture.whenStable();
      expect(q('power-run')!.textContent).toContain('Get the prompt');
      await click('power-run');
    }

    async function pasteAnswer(text: string): Promise<void> {
      const box = el.querySelector<HTMLTextAreaElement>('[data-testid="power-answer"]')!;
      box.value = text;
      box.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    }

    it('offers every enabled option, including the manual ones', () => {
      expect(store.options().map((o) => o.id)).toEqual(expect.arrayContaining(['CLAUDE', 'MANUAL', 'OPEN_IN_CLAUDE']));
    });

    it('prompt → paste answer → review, without calling a server AI', async () => {
      await toManualStep();
      expect(manualPrompt).toHaveBeenCalledWith(texFile, validJobDescription(150).trim(), true, 'MANUAL');
      expect(q('power-step-manual')).not.toBeNull();
      expect(el.querySelector('[data-step="MANUAL"]')).not.toBeNull();
      expect(el.textContent).toContain('Preparing your prompt');

      prompt$.next(PROMPT);
      await fixture.whenStable();
      expect(q('power-manual-notice')!.textContent).toContain('You send the prompt yourself');
      expect((q('power-prompt') as HTMLTextAreaElement).value).toBe(PROMPT.prompt);
      expect(q('power-open-web')!.getAttribute('href')).toBe('https://claude.ai/new');
      expect((q('power-submit-answer') as HTMLButtonElement).disabled).toBe(true);

      await pasteAnswer('{"requirements": []}');
      await click('power-submit-answer');
      expect(manualResult).toHaveBeenCalledWith({ option: 'MANUAL', texSource: POWER_ORIGINAL_TEX, answer: '{"requirements": []}' });

      manualResult$.next(POWER_RESULT);
      await fixture.whenStable();
      expect(q('power-step-review')).not.toBeNull();
      expect(q('power-kept')!.textContent).toContain('4 / 4');
      expect(tailor).not.toHaveBeenCalled();
    });

    it('a bad answer stays on the manual step with the error and keeps the answer', async () => {
      await toManualStep('OPEN_IN_CLAUDE');
      prompt$.next(PROMPT);
      await fixture.whenStable();
      expect(el.textContent).toContain('Run the prompt in Claude');
      await pasteAnswer('not json');
      manualResult.mockReturnValueOnce(throwError(() => toApiError('MANUAL_ANSWER_INVALID')));
      await click('power-submit-answer');
      expect(q('power-step-manual')).not.toBeNull();
      expect(el.querySelector('app-error-banner')).not.toBeNull();
      expect((q('power-answer') as HTMLTextAreaElement).value).toBe('not json');
      expect(powerStepForError('MANUAL_ANSWER_INVALID')).toBe(PowerStep.MANUAL);
    });

    it('a LaTeX error from the prompt request offers "Fix this" → upload', async () => {
      manualPrompt.mockReturnValueOnce(throwError(() => toApiError('NOT_LATEX')));
      await toManualStep();
      expect(el.textContent).toContain("isn't a LaTeX CV");
      el.querySelector<HTMLButtonElement>('app-error-banner button')!.click();
      await fixture.whenStable();
      expect(q('power-step-upload')).not.toBeNull();
    });
  });

  it('prefills the job description from the match results, consent unchecked (US4)', async () => {
    store.setConsent(true);
    TestBed.inject(JobHandoffService).set(validJobDescription(200));
    const f = TestBed.createComponent(PowerWizardComponent);
    await f.whenStable();
    expect(store.jobDescription()).toBe(validJobDescription(200));
    expect(store.consent()).toBe(false);
    expect(f.componentInstance.current()).toBe(PowerStep.UPLOAD);
    f.componentInstance.current.set(PowerStep.JOB);
    await f.whenStable();
    expect(f.nativeElement.querySelector('[data-testid="power-jd-prefilled"]')).not.toBeNull();
    expect(TestBed.inject(JobHandoffService).take()).toBeNull();
  });
});
