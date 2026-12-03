import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

import { Suggestion, SuggestionType } from '../../../core/api.models';

export const SUGGESTION_META: Record<SuggestionType, { label: string; icon: string }> = {
  REORDER: { label: 'Reorder', icon: 'swap_vert' },
  REPHRASE: { label: 'Rephrase', icon: 'edit_note' },
  HIGHLIGHT: { label: 'Highlight', icon: 'star' },
  ADD_IF_TRUE: { label: 'Add only if true', icon: 'add_task' },
};

@Component({
  selector: 'app-suggestions-list',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="suggestions-title">
      <h3 id="suggestions-title" class="title">Suggestions to improve your CV</h3>
      @if (suggestions().length) {
        <ul class="items">
          @for (s of suggestions(); track $index) {
            <li class="item" [attr.data-type]="s.type">
              <mat-icon aria-hidden="true">{{ meta(s.type).icon }}</mat-icon>
              <div class="body">
                <span class="type">{{ meta(s.type).label }}</span>
                <p class="text">{{ s.text }}</p>
              </div>
            </li>
          }
        </ul>
      } @else {
        <p class="empty">No suggestions — your CV already presents its strengths well for this job.</p>
      }
    </section>
  `,
  styles: `
    .title { font: var(--mat-sys-title-medium); margin: 0 0 var(--cv-space-3); }
    .items { list-style: none; padding: 0; margin: 0; display: grid; gap: var(--cv-space-4); }
    .item { display: flex; gap: 12px; align-items: flex-start; }
    .item mat-icon {
      flex: none; box-sizing: content-box; padding: 6px; border-radius: 10px;
      color: var(--mat-sys-on-primary-container); background: var(--mat-sys-primary-container);
    }
    .body { min-width: 0; }
    .type { font: var(--mat-sys-label-large); color: var(--mat-sys-on-surface-variant); }
    .text { margin: 2px 0 0; overflow-wrap: anywhere; }
    .empty { color: var(--mat-sys-on-surface-variant); }
  `,
})
export class SuggestionsListComponent {
  readonly suggestions = input.required<Suggestion[]>();

  protected meta(type: SuggestionType): { label: string; icon: string } {
    return SUGGESTION_META[type] ?? { label: type, icon: 'lightbulb' };
  }
}
