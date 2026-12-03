import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, viewChild } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Clipboard } from '@angular/cdk/clipboard';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleChange, MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';

import { AnalysisStore } from '../../core/analysis.store';
import {
  DEFAULT_INTRO_OPTIONS,
  IntroFormat,
  IntroLanguage,
  IntroLines,
  IntroOptions,
  MANUAL_INTRO_ANSWER_MAX,
  Tone,
} from '../../core/api.models';
import { ErrorBannerComponent } from '../../shared/error-banner/error-banner.component';

interface Choice<T> {
  value: T;
  label: string;
  lang?: string;
}

@Component({
  selector: 'app-intro-panel',
  imports: [
    DecimalPipe,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatIconModule,
    MatProgressSpinnerModule,
    ErrorBannerComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './intro-panel.component.html',
  styleUrl: './intro-panel.component.scss',
})
export class IntroPanelComponent {
  protected readonly store = inject(AnalysisStore);
  private readonly clipboard = inject(Clipboard);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly toneChoices: Choice<Tone>[] = [
    { value: 'FORMAL', label: 'Formal' },
    { value: 'FRIENDLY', label: 'Friendly' },
    { value: 'CONFIDENT', label: 'Confident' },
  ];
  protected readonly linesChoices: Choice<IntroLines>[] = [
    { value: 2, label: '2 lines' },
    { value: 4, label: '4 lines' },
  ];
  protected readonly languageChoices: Choice<IntroLanguage>[] = [
    { value: 'EN', label: 'English', lang: 'en' },
    { value: 'AR', label: 'العربية', lang: 'ar' },
  ];
  protected readonly formatChoices: Choice<IntroFormat>[] = [
    { value: 'EMAIL_OPENER', label: 'Email opener' },
    { value: 'LINKEDIN_MESSAGE', label: 'LinkedIn message' },
    { value: 'COVER_NOTE', label: 'Cover note' },
  ];

  readonly intro = computed(() => this.store.result()?.intro ?? null);
  readonly options = this.store.introOptions;

  /** Language of the paragraph actually shown (not the pending selection). */
  readonly isArabic = computed(() => this.intro()?.options?.language === 'AR');

  /** True when the selected options differ from those used for the shown paragraph. */
  readonly hasPendingChanges = computed(() => {
    const shown = { ...DEFAULT_INTRO_OPTIONS, ...this.intro()?.options };
    const selected = this.options();
    return (
      shown.tone !== selected.tone ||
      shown.lines !== selected.lines ||
      shown.language !== selected.language ||
      shown.format !== selected.format
    );
  });

  protected setOption<K extends keyof IntroOptions>(key: K, change: MatButtonToggleChange): void {
    this.store.setIntroOptions({ [key]: change.value } as IntroOptions);
  }

  /** Manual results regenerate through a copy/paste mini-flow (FR-022). */
  readonly isManual = this.store.isManualResult;

  private readonly introPromptBox = viewChild<ElementRef<HTMLTextAreaElement>>('introPromptBox');
  readonly introAnswerControl = new FormControl('', { nonNullable: true });
  private readonly introAnswer = toSignal(this.introAnswerControl.valueChanges, { initialValue: '' });
  readonly introAnswerLength = computed(() => this.introAnswer().length);
  readonly introAnswerTooLong = computed(() => this.introAnswerLength() > MANUAL_INTRO_ANSWER_MAX);
  readonly canSubmitIntroAnswer = computed(
    () => this.introAnswer().trim().length > 0 && !this.introAnswerTooLong() && !this.store.isRegenerating(),
  );

  constructor() {
    // A new intro prompt starts with an empty answer box.
    effect(() => {
      if (this.store.manualIntroPrompt() === null) this.introAnswerControl.setValue('');
    });
  }

  copyIntroPrompt(): void {
    const text = this.store.manualIntroPrompt();
    if (!text) return;
    const ok = this.clipboard.copy(text);
    this.snackBar.open(ok ? 'Prompt copied to clipboard' : "Couldn't copy — select the prompt text and copy it manually", undefined, {
      duration: 3000,
      politeness: 'polite',
    });
    if (!ok) {
      const box = this.introPromptBox()?.nativeElement;
      box?.focus();
      box?.select();
    }
  }

  submitIntroAnswer(): void {
    if (!this.canSubmitIntroAnswer()) return;
    this.store.submitManualIntro(this.introAnswerControl.value);
  }

  cancelManualIntro(): void {
    this.store.cancelManualIntro();
  }

  copy(): void {
    const text = this.intro()?.text;
    if (!text) return;
    const ok = this.clipboard.copy(text);
    this.snackBar.open(ok ? 'Copied to clipboard' : "Couldn't copy — select the text and copy it manually", undefined, {
      duration: 3000,
      politeness: 'polite',
    });
  }

  regenerate(): void {
    this.store.regenerateIntro();
  }
}
