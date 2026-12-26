import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';
import { axe } from 'jest-axe';

import {
  CONTACT_DETAILS_NOTE,
  LOCAL_CONSENT_TEXT,
  MANUAL_CONSENT_TEXT,
  OptionStepComponent,
} from './option-step.component';
import { AnalysisStore } from '../../../core/analysis.store';
import { ApiService } from '../../../core/api.service';
import { AnalysisOption, ManualPrompt } from '../../../core/api.models';
import { ERROR_MESSAGES, toApiError } from '../../../core/error-messages';
import { WizardStep, WizardStore } from '../../../core/wizard.store';
import {
  makeFile,
  makeManualPrompt,
  makeOption,
  makeOptions,
  makeResult,
  validJobDescription,
} from '../../../testing/fixtures';

/** Migrated from the 001/002 input-form spec: options, consents and submission now live on step 3. */
describe('OptionStepComponent', () => {
  let fixture: ComponentFixture<OptionStepComponent>;
  let el: HTMLElement;
  let store: AnalysisStore;
  let api: { analyze: jest.Mock; regenerateIntro: jest.Mock; getOptions: jest.Mock; createManualPrompt: jest.Mock };
  let options$: Observable<AnalysisOption[]>;
  let manualPrompt$: Observable<ManualPrompt>;

  const analyzeButton = () => el.querySelector<HTMLButtonElement>('button.analyze')!;
  const consentInput = () => el.querySelector<HTMLInputElement>('mat-checkbox.main-consent input[type="checkbox"]')!;
  const trainingInput = () =>
    el.querySelector<HTMLInputElement>('mat-checkbox.training-consent input[type="checkbox"]');
  const consentText = () => el.querySelector('#consent-notice')!.textContent!.replace(/\s+/g, ' ');

  async function create(fillInputs = true): Promise<void> {
    api = {
      analyze: jest.fn(() => of(makeResult())),
      regenerateIntro: jest.fn(),
      getOptions: jest.fn(() => options$),
      createManualPrompt: jest.fn(() => manualPrompt$),
    };
    await TestBed.configureTestingModule({
      imports: [OptionStepComponent],
      providers: [provideRouter([]), { provide: ApiService, useValue: api }],
    }).compileComponents();
    store = TestBed.inject(AnalysisStore);
    if (fillInputs) {
      store.setCvFile(makeFile('cv.pdf'));
      store.setJobDescription(validJobDescription(150));
    }
    fixture = TestBed.createComponent(OptionStepComponent);
    el = fixture.nativeElement;
    await fixture.whenStable();
  }

  async function tickConsent(): Promise<void> {
    consentInput().click();
    await fixture.whenStable();
  }

  async function chooseOption(id: string): Promise<void> {
    el.querySelector<HTMLInputElement>(`[data-option="${id}"] input[type="radio"]`)!.click();
    await fixture.whenStable();
  }

  beforeEach(async () => {
    options$ = of(makeOptions());
    manualPrompt$ = of(makeManualPrompt());
    await create();
  });

  it('has the step heading and test hook', () => {
    expect(el.querySelector('[data-testid="step-option"] h2')!.textContent).toContain('Choose how to analyze');
    expect(el.querySelector('h2')!.getAttribute('tabindex')).toBe('-1');
  });

  it('shows the consent notice naming the recipient, links to /privacy, and is unticked by default', () => {
    expect(consentText()).toContain(
      'Your CV is processed only for this request, is not saved, and is sent to Anthropic (Claude) for analysis.',
    );
    expect(consentText()).toContain(CONTACT_DETAILS_NOTE);
    expect(el.querySelector('a[href="/privacy"]')).not.toBeNull();
    expect(consentInput().checked).toBe(false);
  });

  it('keeps Analyze disabled until consent is given', async () => {
    expect(analyzeButton().disabled).toBe(true);
    await tickConsent();
    expect(consentInput().checked).toBe(true);
    expect(analyzeButton().disabled).toBe(false);
    await tickConsent(); // untick
    expect(analyzeButton().disabled).toBe(true);
  });

  it('keeps Analyze disabled when the file or job description is invalid', async () => {
    TestBed.resetTestingModule();
    await create(false);
    await tickConsent();
    expect(analyzeButton().disabled).toBe(true);
    expect(el.querySelector('#analyze-hint')!.textContent).toContain('Choose a CV file, paste a valid job description');
    store.setCvFile(makeFile('cv.pdf'));
    store.setJobDescription('a'.repeat(99));
    await fixture.whenStable();
    expect(analyzeButton().disabled).toBe(true);
    store.setJobDescription(validJobDescription(100));
    await fixture.whenStable();
    expect(analyzeButton().disabled).toBe(false);
  });

  it('submits to the store and requires consent again for the next analysis', async () => {
    store.setCvFile(makeFile('cv.docx', 2048, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'));
    store.setJobDescription(`  ${validJobDescription(200)}  `);
    await tickConsent();
    analyzeButton().click();
    await fixture.whenStable();

    expect(api.analyze).toHaveBeenCalledTimes(1);
    expect(api.analyze.mock.calls[0][0]).toBe(store.cvFile());
    expect(api.analyze.mock.calls[0][1]).toBe(validJobDescription(200));
    expect(api.analyze.mock.calls[0][2]).toBe(true);
    expect(consentInput().checked).toBe(false);
    expect(analyzeButton().disabled).toBe(true);
    expect(TestBed.inject(WizardStore).current()).toBe(WizardStep.RESULTS);
  });

  describe('analysis options (002 US1)', () => {
    it('loads the options and preselects the default', () => {
      expect(api.getOptions).toHaveBeenCalledTimes(1);
      const checked = el.querySelector('[data-option="CLAUDE"] input[type="radio"]') as HTMLInputElement;
      expect(checked.checked).toBe(true);
      expect(el.querySelectorAll('app-option-picker [data-option]').length).toBe(6);
    });

    it('sends the selected option with the analysis', async () => {
      await tickConsent();
      analyzeButton().click();
      await fixture.whenStable();
      expect(api.analyze.mock.calls[0][4]).toEqual({ option: 'CLAUDE' });
    });

    it('says the CV stays on the CVFit server for the local model', async () => {
      TestBed.resetTestingModule();
      options$ = of([makeOption({ isDefault: true }), makeOption({ id: 'LOCAL', name: 'Local model', recipient: 'the CVFit server' })]);
      await create();
      await chooseOption('LOCAL');
      expect(consentText()).toContain(LOCAL_CONSENT_TEXT);
      expect(consentText()).toContain(CONTACT_DETAILS_NOTE);
    });

    it('resets consent when the option changes (FR-007)', async () => {
      await tickConsent();
      expect(analyzeButton().disabled).toBe(false);
      await chooseOption('MANUAL');
      expect(consentInput().checked).toBe(false);
      expect(analyzeButton().disabled).toBe(true);
    });

    it('cannot select an unavailable option', () => {
      const local = el.querySelector<HTMLInputElement>('[data-option="LOCAL"] input[type="radio"]')!;
      expect(local.disabled).toBe(true);
      expect(el.querySelector('[data-option="LOCAL"]')!.textContent).toContain('Currently unavailable');
    });

    it('shows an error with a retry when options cannot be loaded, and disables Analyze', async () => {
      TestBed.resetTestingModule();
      options$ = throwError(() => toApiError('NETWORK_ERROR', { status: 0 }));
      await create();
      expect(el.textContent).toContain("We couldn't load the analysis options.");
      expect(el.querySelector('app-error-banner [role="alert"]')!.textContent).toContain(ERROR_MESSAGES.NETWORK_ERROR.message);
      await tickConsent();
      expect(analyzeButton().disabled).toBe(true);

      options$ = of(makeOptions());
      el.querySelector<HTMLButtonElement>('button.retry-options')!.click();
      await fixture.whenStable();
      expect(api.getOptions).toHaveBeenCalledTimes(2);
      expect(el.querySelector('app-option-picker')).not.toBeNull();
    });
  });

  describe('manual options (002 US2)', () => {
    it('shows the manual notice and submits to createManualPrompt (not analyze)', async () => {
      await chooseOption('MANUAL');
      expect(consentText()).toContain(MANUAL_CONSENT_TEXT);
      expect(consentText()).toContain(CONTACT_DETAILS_NOTE);
      await tickConsent();
      expect(analyzeButton().textContent!.trim()).toBe('Create prompt');
      analyzeButton().click();
      await fixture.whenStable();
      expect(api.analyze).not.toHaveBeenCalled();
      expect(api.createManualPrompt).toHaveBeenCalledTimes(1);
      expect(api.createManualPrompt.mock.calls[0][3]).toBe('MANUAL');
      expect(consentInput().checked).toBe(false);
      expect(TestBed.inject(WizardStore).current()).toBe(WizardStep.RUN_WITH_AI);
    });

    it('shows "Preparing prompt…" while the prompt is created', async () => {
      TestBed.resetTestingModule();
      manualPrompt$ = new Subject<ManualPrompt>();
      await create();
      await chooseOption('MANUAL');
      await tickConsent();
      analyzeButton().click();
      await fixture.whenStable();
      expect(analyzeButton().textContent).toContain('Preparing prompt…');
      expect(analyzeButton().disabled).toBe(true);
    });

    it('shows prompt-creation errors with a "Fix this" action to the step that fixes them', async () => {
      TestBed.resetTestingModule();
      manualPrompt$ = throwError(() => toApiError('UNREADABLE_FILE', { status: 422 }));
      await create();
      const wizard = TestBed.inject(WizardStore);
      await chooseOption('MANUAL');
      await tickConsent();
      analyzeButton().click();
      await fixture.whenStable();
      const banner = el.querySelector('app-error-banner [role="alert"]')!;
      expect(banner.textContent).toContain(ERROR_MESSAGES.UNREADABLE_FILE.message);
      el.querySelector<HTMLButtonElement>('[data-testid="fix-this"]')!.click();
      expect(wizard.current()).toBe(WizardStep.UPLOAD);
    });
  });

  describe('training-use consent (002 US4)', () => {
    it('appears only for an option that requires it, unticked, naming Google', async () => {
      expect(trainingInput()).toBeNull();
      await chooseOption('GEMINI');
      expect(trainingInput()).not.toBeNull();
      expect(trainingInput()!.checked).toBe(false);
      expect(el.querySelector('mat-checkbox.training-consent')!.textContent).toContain(
        'I agree that Google may use my CV and the job description to improve its products (Gemini free tier)',
      );
      expect(consentText()).toContain('sent to Google (Gemini) for analysis');
      await chooseOption('CLAUDE');
      expect(trainingInput()).toBeNull();
    });

    it('blocks Analyze until ticked and sends trainingConsent=true', async () => {
      await chooseOption('GEMINI');
      await tickConsent();
      expect(analyzeButton().disabled).toBe(true);
      trainingInput()!.click();
      await fixture.whenStable();
      expect(analyzeButton().disabled).toBe(false);
      analyzeButton().click();
      await fixture.whenStable();
      expect(api.analyze.mock.calls[0][4]).toEqual({ option: 'GEMINI', trainingConsent: true });
      // Both consents are required again for the next analysis.
      expect(store.consent()).toBe(false);
      expect(store.trainingConsent()).toBe(false);
    });

    it('resets when the option changes', async () => {
      await chooseOption('GEMINI');
      trainingInput()!.click();
      await fixture.whenStable();
      expect(trainingInput()!.checked).toBe(true);
      await chooseOption('CLAUDE');
      await chooseOption('GEMINI');
      expect(trainingInput()!.checked).toBe(false);
    });
  });

  it('has no axe violations (default and Gemini with training consent)', async () => {
    expect(await axe(el)).toHaveNoViolations();
    await chooseOption('GEMINI');
    expect(await axe(el)).toHaveNoViolations();
  });
});
