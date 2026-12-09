import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { Clipboard } from '@angular/cdk/clipboard';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';

import { AnalysisStore } from '../../core/analysis.store';
import { MANUAL_ANSWER_MAX } from '../../core/api.models';
import { ErrorBannerComponent } from '../../shared/error-banner/error-banner.component';

export const DEFAULT_CLAUDE_DESKTOP_URL = 'claude://claude.ai/new';
export const DEFAULT_CLAUDE_WEB_URL = 'https://claude.ai/new';
export const DESKTOP_URL_PATTERN = /^claude:\/\/claude\.ai\/new(\?q=[^\s]*)?$/;
export const WEB_URL_PATTERN = /^https:\/\/claude\.ai\/[^\s]*$/;

export const OPENED_PREFILLED_MESSAGE =
  "Prompt copied. Paste it into Claude (it may already be filled in), then copy Claude's full answer back here.";
export const OPENED_PASTE_MESSAGE =
  "Prompt copied. Paste it into Claude, then copy Claude's full answer back here.";
export const OPENED_COPY_FAILED_MESSAGE =
  "We couldn't copy the prompt automatically. Select the prompt above, copy it, paste it into Claude, then copy Claude's full answer back here.";

/** Copy/paste flow for "Use your own AI" and "Open in Claude" (002 US2/US3). */
@Component({
  selector: 'app-manual-flow',
  imports: [
    DecimalPipe,
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    ErrorBannerComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './manual-flow.component.html',
  styleUrl: './manual-flow.component.scss',
})
export class ManualFlowComponent {
  protected readonly store = inject(AnalysisStore);
  private readonly clipboard = inject(Clipboard);
  private readonly snackBar = inject(MatSnackBar);
  private readonly sanitizer = inject(DomSanitizer);

  protected readonly MAX = MANUAL_ANSWER_MAX;
  protected readonly answerPlaceholder = "Paste the AI's entire answer, including the opening { and closing }";

  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  private readonly promptBox = viewChild<ElementRef<HTMLTextAreaElement>>('promptBox');

  /**
   * Embedded in the wizard's "Run it with your AI" step (003): the step owns the h2 and focus,
   * so the flow uses an h3 heading and does not move focus itself.
   */
  readonly embedded = input(false);

  // The pasted answer lives in the store so it survives moving between wizard steps (memory only).
  readonly answerControl = new FormControl(this.store.manualAnswer(), { nonNullable: true });
  private readonly answer = toSignal(this.answerControl.valueChanges, {
    initialValue: this.answerControl.value,
  });

  readonly prompt = this.store.manualPrompt;
  readonly isOpenInClaude = computed(() => this.store.manualOption() === 'OPEN_IN_CLAUDE');
  readonly answerLength = computed(() => this.answer().length);
  readonly answerTooLong = computed(() => this.answerLength() > MANUAL_ANSWER_MAX);
  readonly canSubmit = computed(
    () => this.answer().trim().length > 0 && !this.answerTooLong() && !this.store.isSubmittingAnswer(),
  );

  /** Desktop deep link; only claude://claude.ai/new[?q=…] is trusted, else the plain link. */
  readonly desktopUrl = computed(() => {
    const url = this.prompt()?.claudeDesktopUrl ?? '';
    return DESKTOP_URL_PATTERN.test(url) ? url : DEFAULT_CLAUDE_DESKTOP_URL;
  });
  readonly safeDesktopUrl = computed<SafeUrl>(() =>
    // Angular's sanitizer rejects the custom claude: scheme; the URL is validated above.
    this.sanitizer.bypassSecurityTrustUrl(this.desktopUrl()),
  );
  readonly webUrl = computed(() => {
    const url = this.prompt()?.claudeWebUrl ?? '';
    return WEB_URL_PATTERN.test(url) ? url : DEFAULT_CLAUDE_WEB_URL;
  });
  readonly desktopPrefilled = computed(() => this.desktopUrl().includes('?q='));

  /** Message shown after an "Open Claude" button was used. */
  readonly openedMessage = signal<string | null>(null);
  readonly copyFailed = signal(false);

  constructor() {
    this.answerControl.valueChanges.pipe(takeUntilDestroyed()).subscribe((v) => this.store.setManualAnswer(v));
    afterNextRender(() => {
      if (!this.embedded()) this.heading()?.nativeElement.focus();
    });
  }

  copyPrompt(): boolean {
    const text = this.prompt()?.prompt;
    if (!text) return false;
    const ok = this.clipboard.copy(text);
    this.copyFailed.set(!ok);
    if (ok) {
      this.snackBar.open('Prompt copied to clipboard', undefined, { duration: 3000, politeness: 'polite' });
    } else {
      this.snackBar.open("Couldn't copy — select the prompt text and copy it manually", undefined, {
        duration: 5000,
        politeness: 'assertive',
      });
      this.selectPrompt();
    }
    return ok;
  }

  /** Copies first; the link then opens the desktop app (default anchor navigation). */
  onOpenApp(): void {
    const ok = this.copyPrompt();
    this.openedMessage.set(
      ok ? (this.desktopPrefilled() ? OPENED_PREFILLED_MESSAGE : OPENED_PASTE_MESSAGE) : OPENED_COPY_FAILED_MESSAGE,
    );
  }

  /** Copies first; the link then opens claude.ai in a new tab (browser prefill is not relied on). */
  onOpenWeb(): void {
    const ok = this.copyPrompt();
    this.openedMessage.set(ok ? OPENED_PASTE_MESSAGE : OPENED_COPY_FAILED_MESSAGE);
  }

  submit(): void {
    if (!this.canSubmit()) return;
    this.store.submitManualAnswer(this.answerControl.value);
  }

  cancel(): void {
    this.store.cancelManual();
  }

  private selectPrompt(): void {
    const box = this.promptBox()?.nativeElement;
    if (!box) return;
    box.focus();
    box.select();
  }
}
