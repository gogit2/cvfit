import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

import { ApiKeyStore } from '../../core/api-key.store';
import { AnalysisOption } from '../../core/api.models';

const KEY_PAGES: Record<string, string> = {
  CLAUDE: 'https://platform.claude.com/settings/keys',
  GEMINI: 'https://aistudio.google.com/apikey',
  GROQ: 'https://console.groq.com/keys',
};

/** The user's own key for the chosen AI. */
@Component({
  selector: 'app-api-key-field',
  imports: [MatButtonModule, MatCheckboxModule, MatFormFieldModule, MatInputModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="row">
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>Your {{ option().name }} API key</mat-label>
        <input
          matInput
          data-testid="api-key"
          [type]="shown() ? 'text' : 'password'"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          aria-describedby="api-key-note"
          [value]="store.key(option().id)"
          [disabled]="disabled()"
          (input)="store.set(option().id, $any($event.target).value)"
        />
      </mat-form-field>
      <button mat-stroked-button type="button" [attr.aria-pressed]="shown()" (click)="shown.set(!shown())">
        {{ shown() ? 'Hide key' : 'Show key' }}
      </button>
    </div>
    @if (looksWrong()) {
      <p class="wrong" role="status">This doesn't look like a full API key. Copy it again.</p>
    }
    <p class="note" id="api-key-note">
      Usage is charged to your own account. CVFit uses the key only for your requests and never saves it on the server.
      @if (page(); as url) {
        <a [href]="url" target="_blank" rel="noopener noreferrer">Get a key (opens a new tab)</a>
      }
    </p>
    <mat-checkbox
      data-testid="api-key-remember"
      [checked]="store.isRemembered(option().id)"
      [disabled]="disabled()"
      (change)="store.setRemembered(option().id, $event.checked)"
    >
      Remember this key in this browser. Don't use on a shared computer.
    </mat-checkbox>
  `,
  styles: `
    :host { display: block; margin-top: var(--cv-space-4); }
    .row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--cv-space-3); }
    mat-form-field { flex: 1 1 240px; max-width: 480px; }
    .note, .wrong { margin: var(--cv-space-2) 0 0; font: var(--mat-sys-body-small); color: var(--mat-sys-on-surface-variant); }
    .wrong { color: var(--mat-sys-error); }
    mat-checkbox { display: block; margin-top: var(--cv-space-2); }
  `,
})
export class ApiKeyFieldComponent {
  protected readonly store = inject(ApiKeyStore);
  readonly option = input.required<AnalysisOption>();
  readonly disabled = input(false);
  protected readonly shown = signal(false);
  protected readonly page = computed(() => KEY_PAGES[this.option().id]);
  protected readonly looksWrong = computed(() => {
    const id = this.option().id;
    return this.store.key(id) !== '' && !this.store.isValid(id);
  });
}
