import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';

import { ApiError } from '../../core/api.models';

@Component({
  selector: 'app-error-banner',
  imports: [MatIconModule, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="banner" role="alert" [attr.data-code]="error().code">
      <mat-icon aria-hidden="true" class="icon">error</mat-icon>
      <div class="body">
        <p class="message">{{ error().message }}</p>
        <p class="next">{{ error().nextStep }}</p>
        @if (error().retryAfterSeconds !== undefined) {
          <p class="retry">{{ retryText() }}</p>
        }
        @if (actionLabel(); as label) {
          <button mat-stroked-button type="button" class="banner-action" data-testid="fix-this" (click)="action.emit()">
            {{ label }}
          </button>
        }
      </div>
      @if (dismissible()) {
        <button mat-icon-button type="button" (click)="dismissed.emit()" aria-label="Dismiss error">
          <mat-icon aria-hidden="true">close</mat-icon>
        </button>
      }
    </div>
  `,
  styles: `
    .banner {
      display: flex; gap: 12px; align-items: flex-start;
      padding: var(--cv-space-3, 12px) var(--cv-space-4, 16px);
      border-radius: var(--cv-radius-control, 10px);
      background: var(--mat-sys-error-container); color: var(--mat-sys-on-error-container);
      border: 1px solid var(--mat-sys-error);
    }
    .icon { flex: none; margin-top: 2px; }
    .body { flex: 1; min-width: 0; }
    p { margin: 0 0 4px; overflow-wrap: anywhere; }
    .message { font-weight: 600; }
    .banner-action {
      margin-top: var(--cv-space-2, 8px);
      --mat-button-outlined-label-text-color: var(--mat-sys-on-error-container);
      --mat-button-outlined-outline-color: var(--mat-sys-on-error-container);
    }
  `,
})
export class ErrorBannerComponent {
  readonly error = input.required<ApiError>();
  readonly dismissible = input(false);
  readonly dismissed = output<void>();
  /** Optional action button (e.g. "Fix this" / "Choose another option", 003 FR-006). */
  readonly actionLabel = input<string | null>(null);
  readonly action = output<void>();

  protected retryText(): string {
    const s = this.error().retryAfterSeconds ?? 0;
    if (s <= 0) return 'You can try again now.';
    if (s < 60) return `You can try again in ${s} second${s === 1 ? '' : 's'}.`;
    const m = Math.ceil(s / 60);
    return `You can try again in about ${m} minute${m === 1 ? '' : 's'}.`;
  }
}
