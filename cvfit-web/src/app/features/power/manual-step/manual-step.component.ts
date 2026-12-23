import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, output, signal, viewChild } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { Clipboard } from '@angular/cdk/clipboard';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import { MANUAL_ANSWER_MAX } from '../../../core/api.models';
import { PowerStore } from '../../../core/power/power.store';
import { ErrorBannerComponent } from '../../../shared/error-banner/error-banner.component';
import {
  DEFAULT_CLAUDE_DESKTOP_URL,
  DEFAULT_CLAUDE_WEB_URL,
  DESKTOP_URL_PATTERN,
  OPENED_COPY_FAILED_MESSAGE,
  OPENED_PASTE_MESSAGE,
  OPENED_PREFILLED_MESSAGE,
  WEB_URL_PATTERN,
} from '../../manual-flow/manual-flow.component';
import { PowerStep, powerStepForError } from '../power-steps';

/** "Run it with your AI" step of /power (spec 004 US3): copy the prompt, paste the answer back. */
@Component({
  selector: 'app-power-manual-step',
  imports: [
    DecimalPipe,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    ErrorBannerComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './manual-step.component.html',
  styleUrls: ['../../wizard/step.scss', './manual-step.component.scss'],
})
export class PowerManualStepComponent {
  protected readonly store = inject(PowerStore);
  private readonly clipboard = inject(Clipboard);
  private readonly sanitizer = inject(DomSanitizer);
  protected readonly MAX = MANUAL_ANSWER_MAX;

  /** Emitted when the answer was accepted and the review is ready. */
  readonly done = output<void>();
  /** Emitted when an error is fixed on another step (file, job, option). */
  readonly fix = output<PowerStep>();

  private readonly promptBox = viewChild<ElementRef<HTMLTextAreaElement>>('promptBox');

  readonly isOpenInClaude = computed(() => this.store.selectedOptionId() === 'OPEN_IN_CLAUDE');
  readonly answerLength = computed(() => this.store.manualAnswer().length);
  readonly answerTooLong = computed(() => this.answerLength() > MANUAL_ANSWER_MAX);
  readonly canSubmit = computed(
    () => this.store.manualAnswer().trim().length > 0 && !this.answerTooLong() && !this.store.isSubmittingAnswer(),
  );
  /** Errors on the answer stay here; others point to the step that fixes them. */
  readonly fixStep = computed(() => {
    const step = powerStepForError(this.store.manualError()?.code);
    return step === PowerStep.MANUAL ? null : step;
  });

  readonly desktopUrl = computed(() => {
    const url = this.store.manualPrompt()?.desktopUrl ?? '';
    return DESKTOP_URL_PATTERN.test(url) ? url : DEFAULT_CLAUDE_DESKTOP_URL;
  });
  // Angular's sanitizer rejects the custom claude: scheme; the URL is validated above.
  readonly safeDesktopUrl = computed<SafeUrl>(() => this.sanitizer.bypassSecurityTrustUrl(this.desktopUrl()));
  readonly webUrl = computed(() => {
    const url = this.store.manualPrompt()?.webUrl ?? '';
    return WEB_URL_PATTERN.test(url) ? url : DEFAULT_CLAUDE_WEB_URL;
  });
  readonly openedMessage = signal<string | null>(null);
  readonly copyFailed = signal(false);

  copyPrompt(): boolean {
    const text = this.store.manualPrompt()?.prompt;
    if (!text) return false;
    const ok = this.clipboard.copy(text);
    this.copyFailed.set(!ok);
    if (!ok) {
      const box = this.promptBox()?.nativeElement;
      box?.focus();
      box?.select();
    }
    return ok;
  }

  onOpenApp(): void {
    const ok = this.copyPrompt();
    const prefilled = this.desktopUrl().includes('?q=');
    this.openedMessage.set(ok ? (prefilled ? OPENED_PREFILLED_MESSAGE : OPENED_PASTE_MESSAGE) : OPENED_COPY_FAILED_MESSAGE);
  }

  onOpenWeb(): void {
    this.openedMessage.set(this.copyPrompt() ? OPENED_PASTE_MESSAGE : OPENED_COPY_FAILED_MESSAGE);
  }

  onAnswerInput(event: Event): void {
    this.store.setManualAnswer((event.target as HTMLTextAreaElement).value);
  }

  submit(): void {
    if (!this.canSubmit()) return;
    this.store.submitManualAnswer(() => this.done.emit());
  }

  onFix(): void {
    const step = this.fixStep();
    if (!step) return;
    this.store.clearManualError();
    this.fix.emit(step);
  }
}
