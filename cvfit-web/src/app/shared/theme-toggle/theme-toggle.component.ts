import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { ThemePreference, ThemeService } from '../../core/theme.service';

interface ThemeChoice {
  value: ThemePreference;
  label: string;
  icon: string;
}

export const THEME_CHOICES: readonly ThemeChoice[] = [
  { value: 'light', label: 'Light', icon: 'light_mode' },
  { value: 'dark', label: 'Dark', icon: 'dark_mode' },
  { value: 'system', label: 'System', icon: 'contrast' },
];

/**
 * Header Light / Dark / System toggle (FR-013). A native segmented control (buttons with
 * aria-pressed) rather than mat-button-toggle, because it lives in the initial bundle (R8 budget).
 */
@Component({
  selector: 'app-theme-toggle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="theme-toggle" role="group" aria-label="Color theme" data-testid="theme-toggle">
      @for (c of choices; track c.value) {
        <button
          type="button"
          class="choice"
          [class.selected]="theme.preference() === c.value"
          [attr.data-theme-choice]="c.value"
          [attr.aria-pressed]="theme.preference() === c.value"
          [attr.aria-label]="c.label"
          [attr.title]="c.label"
          (click)="theme.set(c.value)"
        >
          <span class="material-symbols-outlined icon" aria-hidden="true">{{ c.icon }}</span>
          <span class="label">{{ c.label }}</span>
        </button>
      }
    </div>
  `,
  styles: `
    :host { display: inline-block; }
    .theme-toggle {
      display: inline-flex;
      padding: 2px;
      gap: 2px;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--cv-radius-control);
      background: var(--mat-sys-surface-container);
    }
    .choice {
      display: inline-flex; align-items: center; justify-content: center; gap: 4px;
      min-width: 44px; min-height: 44px; padding: 0 10px;
      border: 0; border-radius: 8px;
      background: transparent; color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-label-large);
      cursor: pointer;
    }
    .choice:hover { background: var(--mat-sys-surface-container-highest); color: var(--mat-sys-on-surface); }
    .choice.selected {
      background: var(--mat-sys-primary-container);
      color: var(--mat-sys-on-primary-container);
    }
    .choice:focus-visible { outline: 2px solid var(--mat-sys-primary); outline-offset: 1px; }
    .icon { font-size: 20px; line-height: 1; width: 20px; overflow: hidden; }
    @media (max-width: 719.98px) {
      .label { display: none; }
      .choice { padding: 0; }
    }
  `,
})
export class ThemeToggleComponent {
  protected readonly theme = inject(ThemeService);
  protected readonly choices = THEME_CHOICES;
}
