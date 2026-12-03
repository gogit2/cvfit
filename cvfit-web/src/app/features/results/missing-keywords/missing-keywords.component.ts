import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatChipsModule } from '@angular/material/chips';

@Component({
  selector: 'app-missing-keywords',
  imports: [MatChipsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="keywords-title">
      <h3 id="keywords-title" class="title">Missing keywords</h3>
      @if (keywords().length) {
        <p class="help">Important job keywords not found in your CV. Add them only if they are true for you.</p>
        <mat-chip-set aria-labelledby="keywords-title">
          @for (k of keywords(); track k) {
            <mat-chip disableRipple><span dir="auto">{{ k }}</span></mat-chip>
          }
        </mat-chip-set>
      } @else {
        <p class="empty">Your CV already contains the job's important keywords.</p>
      }
    </section>
  `,
  styles: `
    .title { font: var(--mat-sys-title-medium); margin: 0 0 var(--cv-space-2); }
    .help, .empty { margin: 0 0 var(--cv-space-3); color: var(--mat-sys-on-surface-variant); }
  `,
})
export class MissingKeywordsComponent {
  readonly keywords = input.required<string[]>();
}
