import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Subject, of } from 'rxjs';
import { axe } from 'jest-axe';

import { WizardComponent } from './wizard.component';
import { AnalysisStore } from '../../core/analysis.store';
import { ApiService } from '../../core/api.service';
import { AnalysisResult, ManualPrompt } from '../../core/api.models';
import { ERROR_MESSAGES, toApiError } from '../../core/error-messages';
import { JobHandoffService } from '../../core/job-handoff.service';
import { WizardStep, WizardStore } from '../../core/wizard.store';
import { makeFile, makeManualPrompt, makeOptions, makeResult, validJobDescription } from '../../testing/fixtures';

describe('WizardComponent', () => {
  let fixture: ComponentFixture<WizardComponent>;
  let el: HTMLElement;
  let store: AnalysisStore;
  let wizard: WizardStore;
  let analyze$: Subject<AnalysisResult>;
  let manualPrompt$: Subject<ManualPrompt>;
  let manualAnalysis$: Subject<AnalysisResult>;
  let api: Record<string, jest.Mock>;

  const q = <T extends Element = HTMLElement>(sel: string) => el.querySelector<T & HTMLElement>(sel);
  const testId = (id: string) => q(`[data-testid="${id}"]`);
  const nextButton = () => testId('wizard-next') as HTMLButtonElement;
  const backButton = () => testId('wizard-back') as HTMLButtonElement;
  const announcer = () => testId('step-announcer')!.textContent!.trim();

  /** Waits for rendering, including lazily rendered (@defer) result cards. */
  async function stable(): Promise<void> {
    await fixture.whenStable();
    await fixture.whenStable();
  }

  async function click(target: HTMLElement | null): Promise<void> {
    expect(target).not.toBeNull();
    target!.click();
    await stable();
  }

  async function chooseFile(file: File): Promise<void> {
    const input = q<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
    await stable();
  }

  async function typeJd(text: string): Promise<void> {
    const textarea = q<HTMLTextAreaElement>('textarea#job-description')!;
    textarea.value = text;
    textarea.dispatchEvent(new Event('input'));
    await stable();
  }

  async function tickConsent(): Promise<void> {
    await click(q('mat-checkbox.main-consent input[type="checkbox"]'));
  }

  async function chooseOption(id: string): Promise<void> {
    await click(q(`[data-option="${id}"] input[type="radio"]`));
  }

  /** Hero → upload → job → option. */
  async function toOptionStep(): Promise<void> {
    await click(testId('hero-start'));
    await chooseFile(makeFile('cv.pdf'));
    await click(nextButton());
    await typeJd(validJobDescription(150));
    await click(nextButton());
    expect(testId('step-option')).not.toBeNull();
  }

  async function analyzeWithServerOption(): Promise<void> {
    await toOptionStep();
    await tickConsent();
    await click(q('button.analyze'));
  }

  beforeEach(async () => {
    analyze$ = new Subject();
    manualPrompt$ = new Subject();
    manualAnalysis$ = new Subject();
    api = {
      analyze: jest.fn(() => analyze$),
      regenerateIntro: jest.fn(),
      getOptions: jest.fn(() => of(makeOptions())),
      createManualPrompt: jest.fn(() => manualPrompt$),
      createManualAnalysis: jest.fn(() => manualAnalysis$),
    };
    await TestBed.configureTestingModule({
      imports: [WizardComponent],
      providers: [provideRouter([]), { provide: ApiService, useValue: api }],
    }).compileComponents();
    fixture = TestBed.createComponent(WizardComponent);
    el = fixture.nativeElement;
    store = TestBed.inject(AnalysisStore);
    wizard = TestBed.inject(WizardStore);
    document.body.appendChild(el);
    await stable();
  });

  afterEach(() => el.remove());

  describe('hero and navigation (US1)', () => {
    it('shows the hero with tagline, 3 how-it-works steps and the start form (FR-001)', () => {
      expect(q('h1')!.textContent).toContain('Make your CV fit the job');
      expect(el.querySelectorAll('.how-step').length).toBe(3);
      const steps = Array.from(el.querySelectorAll('.how-step h3')).map((h) => h.textContent!.replace(/\s+/g, ' '));
      expect(steps[0]).toContain('Upload your CV');
      expect(steps[1]).toContain('Paste the job');
      expect(steps[2]).toContain('Get your fit and intro');
      expect(testId('stepper')).toBeNull();
      expect(testId('hero-start')!.textContent).toContain('See my match');
    });

    it('goes straight to the option step when Home already has the CV and job', async () => {
      await chooseFile(makeFile('cv.pdf'));
      const job = testId('hero-job') as unknown as HTMLTextAreaElement;
      job.value = validJobDescription();
      job.dispatchEvent(new Event('input'));
      await click(testId('hero-start'));
      expect(wizard.current()).toBe(WizardStep.OPTION);
      expect([...wizard.completed()]).toEqual([WizardStep.UPLOAD, WizardStep.JOB]);
    });

    it('opens the job step when Home has only the CV', async () => {
      await chooseFile(makeFile('cv.pdf'));
      await click(testId('hero-start'));
      expect(wizard.current()).toBe(WizardStep.JOB);
    });

    it('opens the upload step with the stepper when Home is empty', async () => {
      await click(testId('hero-start'));
      expect(testId('step-upload')).not.toBeNull();
      expect(testId('stepper')).not.toBeNull();
      expect(q('[aria-current="step"]')!.textContent).toContain('Upload your CV');
      expect(backButton()).toBeNull(); // no Back on the first step
    });

    it('keeps Next disabled until each step is valid', async () => {
      await click(testId('hero-start'));
      expect(nextButton().disabled).toBe(true);
      await chooseFile(makeFile('cv.txt', 100, 'text/plain'));
      expect(nextButton().disabled).toBe(true);
      await chooseFile(makeFile('cv.pdf'));
      expect(nextButton().disabled).toBe(false);
      await click(nextButton());

      expect(testId('step-job')).not.toBeNull();
      expect(nextButton().disabled).toBe(true);
      await typeJd('a'.repeat(99));
      expect(nextButton().disabled).toBe(true);
      expect(q('#jd-error')!.textContent).toContain('too short');
      await typeJd(validJobDescription(100));
      expect(nextButton().disabled).toBe(false);
      await click(nextButton());

      expect(testId('step-option')).not.toBeNull();
      expect(nextButton()).toBeNull(); // the step's own primary action
      expect(q<HTMLButtonElement>('button.analyze')!.disabled).toBe(true);
      await tickConsent();
      expect(q<HTMLButtonElement>('button.analyze')!.disabled).toBe(false);
    });

    it('Back and the stepper keep the file, job description and option', async () => {
      await toOptionStep();
      await chooseOption('GEMINI');
      await click(backButton());
      expect(testId('step-job')).not.toBeNull();
      expect(q<HTMLTextAreaElement>('textarea')!.value).toBe(validJobDescription(150));
      await click(backButton());
      expect(testId('file-preview')!.textContent).toContain('cv.pdf');

      // Completed steps are buttons in the stepper; Option was visited and can be reopened.
      await click(q('[data-step="OPTION"] button'));
      expect(testId('step-option')).not.toBeNull();
      expect(q<HTMLInputElement>('[data-option="GEMINI"] input[type="radio"]')!.checked).toBe(true);
      // Future steps are not clickable.
      expect(q('[data-step="RESULTS"] button')).toBeNull();
    });

    it('moves focus to the new step heading and announces "Step N of M: heading"', async () => {
      await click(testId('hero-start'));
      expect(announcer()).toBe('Step 1 of 4: Upload your CV');
      expect(document.activeElement).toBe(q('[data-testid="step-upload"] h2'));

      await chooseFile(makeFile('cv.pdf'));
      await click(nextButton());
      expect(announcer()).toBe('Step 2 of 4: Paste the job description');
      const heading = q('[data-testid="step-job"] h2')!;
      expect(heading.getAttribute('tabindex')).toBe('-1');
      expect(document.activeElement).toBe(heading);
    });
  });

  describe('server analysis and results (migrated from the 001/002 home page spec)', () => {
    it('goes from loading (progress with step label) to results and focuses the results heading', async () => {
      await analyzeWithServerOption();
      expect(testId('step-results')).not.toBeNull();
      expect(q('app-progress')).not.toBeNull();
      expect(el.textContent).toContain('Reading your CV…');
      expect(q('app-score-summary')).toBeNull();
      // The stepper cannot be used while the analysis runs.
      expect(q<HTMLButtonElement>('[data-step="UPLOAD"] button')!.disabled).toBe(true);
      expect(backButton().disabled).toBe(true);

      analyze$.next(makeResult());
      await stable();

      expect(q('app-progress')).toBeNull();
      const heading = q('[data-testid="step-results"] h2')!;
      expect(heading.textContent).toContain('Your CV fit');
      expect(document.activeElement).toBe(heading);
      expect(q('app-score-summary')!.textContent).toContain('72');
      expect(testId('score-gauge')!.getAttribute('aria-label')).toBe('Overall match 72 out of 100');
      expect(q('app-category-breakdown')).not.toBeNull();
      expect(testId('category-bar-SKILLS')).not.toBeNull();
      expect(q('app-requirements-list')!.textContent).toContain('Partially met');
      expect(q('app-requirements-list')!.textContent).toContain('Must-have');
      expect(q('blockquote.evidence')!.getAttribute('dir')).toBe('auto');
      expect(q('app-missing-keywords')!.textContent).toContain('Kubernetes');
      expect(q('app-suggestions-list')!.textContent).toContain('Add only if true');
      expect(q('app-intro-panel')).not.toBeNull();
      expect(el.textContent).toContain('Score capped at 75.');
    });

    it('shows an error banner with the mapped message on failure', async () => {
      await analyzeWithServerOption();
      analyze$.error(toApiError('EMPTY_CV_TEXT', { status: 422 }));
      await stable();

      const banner = q('app-error-banner [role="alert"]')!;
      expect(banner.textContent).toContain(ERROR_MESSAGES.EMPTY_CV_TEXT.message);
      expect(banner.textContent).toContain(ERROR_MESSAGES.EMPTY_CV_TEXT.nextStep);
      expect(q('app-progress')).toBeNull();
      expect(q('app-score-summary')).toBeNull();
    });

    it('shows retry-after time for rate limiting', async () => {
      await analyzeWithServerOption();
      analyze$.error(toApiError('RATE_LIMITED', { status: 429, retryAfterSeconds: 45 }));
      await stable();
      expect(q('[role="alert"]')!.textContent).toContain('try again in 45 seconds');
    });

    it('shows which option produced the results and the unverified-citation warning', async () => {
      await analyzeWithServerOption();
      analyze$.next(makeResult({ option: 'CLAUDE', unverifiedCitations: 2 }));
      await stable();
      const summary = q('app-score-summary')!.textContent!;
      expect(summary).toContain('Analyzed with Claude');
      expect(summary).toContain('2 citations could not be verified in your CV and were treated as gaps');
    });

    it('sends exactly the same request as before the redesign (FR-016)', async () => {
      await analyzeWithServerOption();
      expect(api['analyze']).toHaveBeenCalledTimes(1);
      const [file, jd, consent, introOptions, selection] = api['analyze'].mock.calls[0];
      expect((file as File).name).toBe('cv.pdf');
      expect(jd).toBe(validJobDescription(150));
      expect(consent).toBe(true);
      expect(introOptions).toEqual({ tone: 'FORMAL', lines: 4, language: 'EN', format: 'EMAIL_OPENER' });
      expect(selection).toEqual({ option: 'CLAUDE' });
    });
  });

  it('"Power my CV" on the results hands the job description to /power (spec 004 US4)', async () => {
    const router = TestBed.inject(Router);
    const nav = jest.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    await analyzeWithServerOption();
    analyze$.next(makeResult());
    await stable();
    await click(testId('power-my-cv'));
    expect(nav).toHaveBeenCalledWith('/power');
    expect(TestBed.inject(JobHandoffService).take()).toBe(store.jobDescription());
  });

  it('starts with the job and CV sent from job search (spec 005 US5)', () => {
    const cv = makeFile('from-jobs.pdf');
    TestBed.inject(JobHandoffService).set('A job from job search', cv);
    TestBed.createComponent(WizardComponent);
    expect(store.jobDescription()).toBe('A job from job search');
    expect(store.cvFile()).toBe(cv);
    expect(wizard.current()).toBe(WizardStep.UPLOAD);
  });

  describe('"Fix this" (FR-006)', () => {
    async function failWith(code: Parameters<typeof toApiError>[0]): Promise<void> {
      await analyzeWithServerOption();
      analyze$.error(toApiError(code, { status: 400 }));
      await stable();
    }

    it('JOB_DESCRIPTION_TOO_SHORT opens the job step', async () => {
      await failWith('JOB_DESCRIPTION_TOO_SHORT');
      const fix = testId('fix-this')!;
      expect(fix.textContent).toContain('Fix this');
      await click(fix);
      expect(testId('step-job')).not.toBeNull();
      expect(q<HTMLTextAreaElement>('textarea')!.value).toBe(validJobDescription(150));
    });

    it('UNSUPPORTED_FORMAT opens the upload step', async () => {
      await failWith('UNSUPPORTED_FORMAT');
      await click(testId('fix-this'));
      expect(testId('step-upload')).not.toBeNull();
    });

    it('AI_UNAVAILABLE offers "Choose another option" and opens the option step', async () => {
      await failWith('AI_UNAVAILABLE');
      const fix = testId('fix-this')!;
      expect(fix.textContent).toContain('Choose another option');
      await click(fix);
      expect(testId('step-option')).not.toBeNull();
    });

    it('network errors have no "Fix this" action', async () => {
      await failWith('NETWORK_ERROR');
      expect(testId('fix-this')).toBeNull();
    });
  });

  describe('manual options (002 flow inside the wizard)', () => {
    async function createPrompt(option = 'MANUAL'): Promise<void> {
      await toOptionStep();
      await chooseOption(option);
      await tickConsent();
      await click(q('button.analyze'));
      manualPrompt$.next(makeManualPrompt());
      await stable();
    }

    it('adds the "Run it with your AI" step and shows the manual flow, then the normal results', async () => {
      await createPrompt();
      expect(el.querySelectorAll('[data-testid="stepper"] li').length).toBe(5);
      expect(testId('step-run')).not.toBeNull();
      expect(q('[data-testid="step-run"] h2')!.textContent).toContain('Run it with your AI');
      expect(q('app-manual-flow')).not.toBeNull();
      expect(document.activeElement).toBe(q('[data-testid="step-run"] h2'));
      expect(announcer()).toBe('Step 4 of 5: Run it with your AI');

      const answer = q<HTMLTextAreaElement>('textarea.answer-box')!;
      answer.value = '{}';
      answer.dispatchEvent(new Event('input'));
      await stable();
      await click(q('button.submit-answer'));
      manualAnalysis$.next(makeResult({ option: 'MANUAL' }));
      await stable();

      expect(q('app-manual-flow')).toBeNull();
      expect(testId('step-results')).not.toBeNull();
      expect(q('app-score-summary')!.textContent).toContain('Analyzed with Use your own AI');
    });

    it('keeps the pasted answer when going back and forth', async () => {
      await createPrompt();
      const answer = q<HTMLTextAreaElement>('textarea.answer-box')!;
      answer.value = '{"partial"';
      answer.dispatchEvent(new Event('input'));
      await stable();
      await click(backButton());
      expect(testId('step-option')).not.toBeNull();
      await click(q('[data-step="RUN_WITH_AI"] button'));
      expect(q<HTMLTextAreaElement>('textarea.answer-box')!.value).toBe('{"partial"');
    });

    it('editing the job description after the prompt discards the prompt and answer (FR-005)', async () => {
      await createPrompt();
      await click(q('[data-step="JOB"] button'));
      await typeJd(validJobDescription(170));
      expect(store.manualPrompt()).toBeNull();
      expect(store.manualAnswer()).toBe('');
      expect(q('[data-step="RUN_WITH_AI"] button')).toBeNull();
      expect(q('[data-step="OPTION"] button')).not.toBeNull();
    });
  });

  it('"Start a new analysis" clears all data and opens the upload step (FR-007)', async () => {
    await analyzeWithServerOption();
    analyze$.next(makeResult());
    await stable();
    await click(testId('start-over'));
    expect(testId('step-upload')).not.toBeNull();
    expect(testId('dropzone')).not.toBeNull();
    expect(store.cvFile()).toBeNull();
    expect(store.jobDescription()).toBe('');
    expect(store.result()).toBeNull();
    expect(wizard.current()).toBe(WizardStep.UPLOAD);
    expect(document.activeElement).toBe(q('[data-testid="step-upload"] h2'));
  });

  describe('accessibility (jest-axe, SC-003)', () => {
    async function expectNoViolations(): Promise<void> {
      expect(await axe(el)).toHaveNoViolations();
    }

    it.each(['light', 'dark'])('has no violations on the hero and each step (%s theme)', async (theme) => {
      document.documentElement.dataset['theme'] = theme;
      try {
        await expectNoViolations(); // hero
        await click(testId('hero-start'));
        await expectNoViolations(); // upload
        await chooseFile(makeFile('cv.pdf'));
        await expectNoViolations(); // upload with preview
        await click(nextButton());
        await expectNoViolations(); // job
        await typeJd(validJobDescription(150));
        await click(nextButton());
        await expectNoViolations(); // option
        await chooseOption('MANUAL');
        await tickConsent();
        await click(q('button.analyze'));
        manualPrompt$.next(makeManualPrompt());
        await stable();
        await expectNoViolations(); // run with your AI
        store.submitManualAnswer('{}');
        manualAnalysis$.next(makeResult({ option: 'MANUAL' }));
        await stable();
        await expectNoViolations(); // results
      } finally {
        delete document.documentElement.dataset['theme'];
      }
    });
  });
});
