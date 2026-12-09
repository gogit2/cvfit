import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Clipboard } from '@angular/cdk/clipboard';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Subject, of } from 'rxjs';

import {
  ManualFlowComponent,
  OPENED_COPY_FAILED_MESSAGE,
  OPENED_PASTE_MESSAGE,
  OPENED_PREFILLED_MESSAGE,
} from './manual-flow.component';
import { AnalysisStore } from '../../core/analysis.store';
import { ApiService } from '../../core/api.service';
import { AnalysisResult, ManualOptionId, ManualPrompt } from '../../core/api.models';
import { toApiError } from '../../core/error-messages';
import { makeFile, makeManualPrompt, makeOptions, makeResult } from '../../testing/fixtures';

describe('ManualFlowComponent', () => {
  let fixture: ComponentFixture<ManualFlowComponent>;
  let el: HTMLElement;
  let store: AnalysisStore;
  let analysis$: Subject<AnalysisResult>;
  let api: Record<string, jest.Mock>;
  let clipboard: { copy: jest.Mock };
  let snackBar: { open: jest.Mock };
  let prompt: ManualPrompt;

  async function setup(option: ManualOptionId = 'MANUAL', promptOverrides: Partial<ManualPrompt> = {}): Promise<void> {
    analysis$ = new Subject();
    prompt = makeManualPrompt(promptOverrides);
    api = {
      getOptions: jest.fn(() => of(makeOptions())),
      createManualPrompt: jest.fn(() => of(prompt)),
      createManualAnalysis: jest.fn(() => analysis$),
      analyze: jest.fn(),
      regenerateIntro: jest.fn(),
    };
    clipboard = { copy: jest.fn(() => true) };
    snackBar = { open: jest.fn() };
    await TestBed.configureTestingModule({
      imports: [ManualFlowComponent],
      providers: [
        { provide: ApiService, useValue: api },
        { provide: Clipboard, useValue: clipboard },
        { provide: MatSnackBar, useValue: snackBar },
      ],
    }).compileComponents();
    store = TestBed.inject(AnalysisStore);
    store.loadOptions();
    store.selectOption(option);
    store.createManualPrompt(makeFile(), 'JD', true);

    fixture = TestBed.createComponent(ManualFlowComponent);
    el = fixture.nativeElement;
    document.body.appendChild(el);
    // jsdom cannot navigate: stop default link navigation after the component's handlers ran.
    el.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('a')) e.preventDefault();
    });
    await fixture.whenStable();
  }

  afterEach(() => el?.remove());

  const promptBox = () => el.querySelector<HTMLTextAreaElement>('textarea.prompt-box')!;
  const answerBox = () => el.querySelector<HTMLTextAreaElement>('textarea.answer-box')!;
  const submitButton = () => el.querySelector<HTMLButtonElement>('button.submit-answer')!;
  const openApp = () => el.querySelector<HTMLAnchorElement>('a.open-app')!;
  const openWeb = () => el.querySelector<HTMLAnchorElement>('a.open-web')!;
  const openedMessage = () => el.querySelector('.opened-message')!.textContent!.trim();

  async function typeAnswer(text: string): Promise<void> {
    answerBox().value = text;
    answerBox().dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  describe('Use your own AI (US2)', () => {
    it('shows numbered steps and the prompt in a read-only, selectable box', async () => {
      await setup();
      expect(el.querySelectorAll('ol.steps > li').length).toBe(3);
      expect(promptBox().value).toBe(prompt.prompt);
      expect(promptBox().readOnly).toBe(true);
      expect(promptBox().disabled).toBe(false);
      expect(el.textContent).toContain(`${prompt.promptChars} characters`);
    });

    it('copies the prompt and confirms', async () => {
      await setup();
      el.querySelector<HTMLButtonElement>('button.copy-prompt')!.click();
      expect(clipboard.copy).toHaveBeenCalledWith(prompt.prompt);
      expect(snackBar.open).toHaveBeenCalledWith('Prompt copied to clipboard', undefined, expect.any(Object));
    });

    it('selects the prompt text when the clipboard is blocked', async () => {
      await setup();
      clipboard.copy.mockReturnValue(false);
      el.querySelector<HTMLButtonElement>('button.copy-prompt')!.click();
      await fixture.whenStable();
      expect(snackBar.open).toHaveBeenCalledWith(expect.stringContaining("Couldn't copy"), undefined, expect.any(Object));
      expect(document.activeElement).toBe(promptBox());
      expect(el.querySelector('.copy-failed')!.textContent).toContain('copy it yourself');
    });

    it('updates the live counter and blocks answers over 100,000 characters', async () => {
      await setup();
      const counter = () => el.querySelector('.answer-counter')!.textContent!.trim();
      expect(counter()).toBe('0 / 100,000');
      expect(submitButton().disabled).toBe(true);

      await typeAnswer('a'.repeat(1234));
      expect(counter()).toBe('1,234 / 100,000');
      expect(submitButton().disabled).toBe(false);

      await typeAnswer('a'.repeat(100_000));
      expect(submitButton().disabled).toBe(false);

      await typeAnswer('a'.repeat(100_001));
      expect(submitButton().disabled).toBe(true);
      expect(el.querySelector('.answer-counter')!.classList).toContain('over');
      expect(el.textContent).toContain('longer than 100,000 characters');
    });

    it('submits the answer with the in-memory CV text', async () => {
      await setup();
      await typeAnswer('{"candidateProfile":{}}');
      submitButton().click();
      await fixture.whenStable();
      expect(api['createManualAnalysis']).toHaveBeenCalledWith({
        option: 'MANUAL',
        cvText: prompt.cvText,
        introOptions: prompt.introOptions,
        answer: '{"candidateProfile":{}}',
      });
      expect(submitButton().disabled).toBe(true);
      expect(submitButton().textContent).toContain('Checking the answer');
    });

    it('keeps the user on the step with the answer and a specific error when the answer is invalid', async () => {
      await setup();
      await typeAnswer('Here is my analysis in prose.');
      submitButton().click();
      analysis$.error(toApiError('MANUAL_ANSWER_INVALID', { status: 422, reason: 'NOT_JSON' }));
      await fixture.whenStable();

      const alert = el.querySelector('app-error-banner [role="alert"]')!;
      expect(alert.textContent).toContain("Copy the AI's entire answer, including the opening { and closing }.");
      expect(answerBox().value).toBe('Here is my analysis in prose.');
      expect(promptBox().value).toBe(prompt.prompt);
      expect(submitButton().disabled).toBe(false);
      expect(store.result()).toBeNull();
    });

    it('offers the Claude buttons as secondary actions', async () => {
      await setup();
      expect(openApp().classList).toContain('mat-mdc-outlined-button');
      expect(openWeb().classList).toContain('mat-mdc-outlined-button');
      expect(el.querySelector('button.copy-prompt')!.classList).toContain('mat-mdc-unelevated-button');
    });

    it('Start over discards the prompt', async () => {
      await setup();
      el.querySelector<HTMLButtonElement>('button.cancel-manual')!.click();
      await fixture.whenStable();
      expect(store.manualPrompt()).toBeNull();
      expect(el.querySelector('section.manual-flow')).toBeNull();
    });
  });

  describe('Open in Claude (US3)', () => {
    it('shows the Claude buttons as primary actions', async () => {
      await setup('OPEN_IN_CLAUDE');
      expect(openApp().classList).toContain('mat-mdc-unelevated-button');
      expect(openWeb().classList).toContain('mat-mdc-unelevated-button');
      expect(el.querySelector('button.copy-prompt')!.classList).toContain('mat-mdc-outlined-button');
    });

    it('"Open Claude app" copies the prompt first and links to the prefilled desktop URL', async () => {
      await setup('OPEN_IN_CLAUDE');
      expect(openApp().getAttribute('href')).toBe(prompt.claudeDesktopUrl);
      openApp().click();
      await fixture.whenStable();
      expect(clipboard.copy).toHaveBeenCalledWith(prompt.prompt);
      expect(openedMessage()).toBe(OPENED_PREFILLED_MESSAGE);
    });

    it('tells the user to paste when the prompt is too long to prefill', async () => {
      await setup('OPEN_IN_CLAUDE', { claudeDesktopUrl: 'claude://claude.ai/new' });
      expect(openApp().getAttribute('href')).toBe('claude://claude.ai/new');
      openApp().click();
      await fixture.whenStable();
      expect(clipboard.copy).toHaveBeenCalledWith(prompt.prompt);
      expect(openedMessage()).toBe(OPENED_PASTE_MESSAGE);
    });

    it('"Open Claude in browser" copies first and opens claude.ai in a new tab without opener', async () => {
      await setup('OPEN_IN_CLAUDE');
      const link = openWeb();
      expect(link.getAttribute('href')).toBe('https://claude.ai/new');
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toContain('noopener');
      link.click();
      await fixture.whenStable();
      expect(clipboard.copy).toHaveBeenCalledWith(prompt.prompt);
      expect(openedMessage()).toBe(OPENED_PASTE_MESSAGE);
    });

    it('explains manual copying when the clipboard is blocked', async () => {
      await setup('OPEN_IN_CLAUDE');
      clipboard.copy.mockReturnValue(false);
      openWeb().click();
      await fixture.whenStable();
      expect(openedMessage()).toBe(OPENED_COPY_FAILED_MESSAGE);
    });

    it('ignores unexpected URLs from the server and falls back to safe Claude links', async () => {
      await setup('OPEN_IN_CLAUDE', { claudeDesktopUrl: 'javascript:alert(1)', claudeWebUrl: 'https://evil.example/' });
      expect(openApp().getAttribute('href')).toBe('claude://claude.ai/new');
      expect(openWeb().getAttribute('href')).toBe('https://claude.ai/new');
    });

    it('pasting the answer back works the same way', async () => {
      await setup('OPEN_IN_CLAUDE');
      await typeAnswer('{}');
      submitButton().click();
      expect(api['createManualAnalysis']).toHaveBeenCalledWith(expect.objectContaining({ option: 'OPEN_IN_CLAUDE' }));
      analysis$.next(makeResult({ option: 'OPEN_IN_CLAUDE' }));
      await fixture.whenStable();
      expect(store.status()).toBe('success');
    });
  });
});
