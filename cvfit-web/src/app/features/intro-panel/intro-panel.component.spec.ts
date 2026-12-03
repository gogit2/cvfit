import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Clipboard } from '@angular/cdk/clipboard';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Subject, of } from 'rxjs';

import { IntroPanelComponent } from './intro-panel.component';
import { AnalysisStore } from '../../core/analysis.store';
import { ApiService } from '../../core/api.service';
import { AnalysisResult, IntroParagraph } from '../../core/api.models';
import { ERROR_MESSAGES, toApiError } from '../../core/error-messages';
import { makeFile, makeIntro, makeResult } from '../../testing/fixtures';

describe('IntroPanelComponent', () => {
  let fixture: ComponentFixture<IntroPanelComponent>;
  let el: HTMLElement;
  let store: AnalysisStore;
  let api: { analyze: jest.Mock; regenerateIntro: jest.Mock };
  let intro$: Subject<IntroParagraph>;
  let clipboard: { copy: jest.Mock };
  let snackBar: { open: jest.Mock };

  const introText = () => el.querySelector<HTMLElement>('[data-testid="intro-text"]')!;

  async function setup(result: AnalysisResult = makeResult()): Promise<void> {
    intro$ = new Subject();
    api = { analyze: jest.fn(() => of(result)), regenerateIntro: jest.fn(() => intro$) };
    clipboard = { copy: jest.fn(() => true) };
    snackBar = { open: jest.fn() };
    await TestBed.configureTestingModule({
      imports: [IntroPanelComponent],
      providers: [
        { provide: ApiService, useValue: api },
        { provide: Clipboard, useValue: clipboard },
        { provide: MatSnackBar, useValue: snackBar },
      ],
    }).compileComponents();
    store = TestBed.inject(AnalysisStore);
    store.analyze(makeFile(), 'JD', true);
    api.analyze.mockClear();
    fixture = TestBed.createComponent(IntroPanelComponent);
    el = fixture.nativeElement;
    await fixture.whenStable();
  }

  async function clickToggle(label: string): Promise<void> {
    const button = Array.from(el.querySelectorAll<HTMLButtonElement>('mat-button-toggle button')).find(
      (b) => b.textContent!.trim() === label,
    );
    if (!button) throw new Error(`Toggle "${label}" not found`);
    button.click();
    await fixture.whenStable();
  }

  function clickButton(selector: string): void {
    el.querySelector<HTMLButtonElement>(selector)!.click();
  }

  it('renders the intro text preserving line breaks, LTR for English', async () => {
    await setup();
    expect(introText().textContent).toBe(makeIntro().text);
    expect(introText().textContent).toContain('\n');
    expect(introText().getAttribute('dir')).toBe('ltr');
    expect(introText().getAttribute('lang')).toBe('en');
  });

  it('sets dir="rtl" and lang="ar" for Arabic intros', async () => {
    await setup(
      makeResult({
        intro: makeIntro({ text: 'مهندس برمجيات.\nخبرة ثلاث سنوات.', options: { tone: 'FORMAL', lines: 2, language: 'AR', format: 'EMAIL_OPENER' } }),
      }),
    );
    expect(introText().getAttribute('dir')).toBe('rtl');
    expect(introText().getAttribute('lang')).toBe('ar');
  });

  it('copies the exact text and shows a confirmation', async () => {
    await setup();
    clickButton('button.copy');
    expect(clipboard.copy).toHaveBeenCalledWith(makeIntro().text);
    expect(snackBar.open).toHaveBeenCalledWith('Copied to clipboard', undefined, expect.any(Object));
  });

  it('offers all option toggles', async () => {
    await setup();
    const labels = Array.from(el.querySelectorAll('mat-button-toggle')).map((t) => t.textContent!.trim());
    expect(labels).toEqual([
      'Formal', 'Friendly', 'Confident',
      '2 lines', '4 lines',
      'English', 'العربية',
      'Email opener', 'LinkedIn message', 'Cover note',
    ]);
  });

  it('regenerate posts held profiles + selected options, does not call analyze, and replaces only the intro', async () => {
    await setup();
    const before = store.result()!;

    await clickToggle('Friendly');
    await clickToggle('العربية');
    await clickToggle('Cover note');
    await clickToggle('4 lines');
    clickButton('button.regenerate');
    await fixture.whenStable();

    expect(api.regenerateIntro).toHaveBeenCalledWith(
      before.candidateProfile,
      before.jobProfile,
      { tone: 'FRIENDLY', lines: 4, language: 'AR', format: 'COVER_NOTE' },
      { option: 'CLAUDE' },
    );
    expect(api.analyze).not.toHaveBeenCalled();
    expect(el.querySelector('button.regenerate')!.textContent).toContain('Regenerating');

    const newIntro = makeIntro({
      text: 'سطر أول\nسطر ثاني\nسطر ثالث\nسطر رابع',
      options: { tone: 'FRIENDLY', lines: 4, language: 'AR', format: 'COVER_NOTE' },
    });
    intro$.next(newIntro);
    await fixture.whenStable();

    expect(introText().textContent).toBe(newIntro.text);
    expect(introText().getAttribute('dir')).toBe('rtl');
    const after = store.result()!;
    expect(after.intro).toEqual(newIntro);
    expect(after.matched).toBe(before.matched);
    expect(after.gaps).toBe(before.gaps);
    expect(after.breakdown).toBe(before.breakdown);
    expect(after.overallScore).toBe(before.overallScore);
  });

  it('shows intro errors inline and keeps the previous intro visible', async () => {
    await setup();
    clickButton('button.regenerate');
    await fixture.whenStable();
    intro$.error(toApiError('RATE_LIMITED', { status: 429, retryAfterSeconds: 12 }));
    await fixture.whenStable();

    const alert = el.querySelector('app-error-banner [role="alert"]')!;
    expect(alert).not.toBeNull();
    expect(alert.textContent).toContain(ERROR_MESSAGES.RATE_LIMITED.message);
    expect(alert.textContent).toContain('try again in 12 seconds');
    expect(introText().textContent).toBe(makeIntro().text);
    expect(el.querySelector<HTMLButtonElement>('button.regenerate')!.disabled).toBe(false);
  });

  describe('manual results (copy/paste regeneration)', () => {
    let introPrompt$: Subject<{ prompt: string }>;
    let manualIntro$: Subject<IntroParagraph>;

    async function setupManual(): Promise<void> {
      await setup(makeResult({ option: 'MANUAL' }));
      introPrompt$ = new Subject();
      manualIntro$ = new Subject();
      (api as unknown as Record<string, jest.Mock>)['createManualIntroPrompt'] = jest.fn(() => introPrompt$);
      (api as unknown as Record<string, jest.Mock>)['createManualIntro'] = jest.fn(() => manualIntro$);
    }

    const manualApi = () => api as unknown as Record<string, jest.Mock>;

    it('Regenerate shows a prompt to copy and accepts the pasted answer, replacing only the intro', async () => {
      await setupManual();
      const before = store.result()!;
      expect(el.querySelector('.manual-note')).not.toBeNull();

      clickButton('button.regenerate');
      await fixture.whenStable();
      expect(api.regenerateIntro).not.toHaveBeenCalled();
      expect(manualApi()['createManualIntroPrompt']).toHaveBeenCalledWith(
        before.candidateProfile,
        before.jobProfile,
        expect.objectContaining({ lines: 2 }),
      );

      introPrompt$.next({ prompt: 'Write a 2-line intro…' });
      await fixture.whenStable();
      const promptBox = el.querySelector<HTMLTextAreaElement>('textarea.intro-prompt-box')!;
      expect(promptBox.value).toBe('Write a 2-line intro…');
      expect(promptBox.readOnly).toBe(true);

      clickButton('button.copy-intro-prompt');
      expect(clipboard.copy).toHaveBeenCalledWith('Write a 2-line intro…');

      const submit = () => el.querySelector<HTMLButtonElement>('button.submit-intro-answer')!;
      expect(submit().disabled).toBe(true);
      const answer = el.querySelector<HTMLTextAreaElement>('textarea.intro-answer-box')!;
      answer.value = '{"text":"Line one.\\nLine two."}';
      answer.dispatchEvent(new Event('input'));
      await fixture.whenStable();
      expect(submit().disabled).toBe(false);
      submit().click();
      await fixture.whenStable();
      expect(manualApi()['createManualIntro']).toHaveBeenCalledWith(answer.value, expect.objectContaining({ lines: 2 }));

      const newIntro = makeIntro({ text: 'Line one.\nLine two.' });
      manualIntro$.next(newIntro);
      await fixture.whenStable();
      expect(introText().textContent).toBe(newIntro.text);
      expect(store.result()!.matched).toBe(before.matched);
      expect(el.querySelector('textarea.intro-prompt-box')).toBeNull();
    });

    it('keeps the mini-flow and shows the error when the pasted intro is invalid', async () => {
      await setupManual();
      clickButton('button.regenerate');
      introPrompt$.next({ prompt: 'p' });
      await fixture.whenStable();
      const answer = el.querySelector<HTMLTextAreaElement>('textarea.intro-answer-box')!;
      answer.value = 'nope';
      answer.dispatchEvent(new Event('input'));
      await fixture.whenStable();
      clickButton('button.submit-intro-answer');
      manualIntro$.error(toApiError('MANUAL_ANSWER_INVALID', { status: 422, reason: 'NOT_JSON' }));
      await fixture.whenStable();

      expect(el.querySelector('app-error-banner [role="alert"]')!.textContent).toContain('opening { and closing }');
      expect(el.querySelector('textarea.intro-prompt-box')).not.toBeNull();
      expect(introText().textContent).toBe(makeIntro().text);
    });
  });
});
