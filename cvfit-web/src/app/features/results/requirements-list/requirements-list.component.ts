import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatChipsModule } from '@angular/material/chips';

import { Gap, MatchedRequirement, MatchStatus, Priority } from '../../../core/api.models';

export const STATUS_LABELS: Record<MatchStatus, string> = { MET: 'Met', PARTIAL: 'Partially met' };
export const PRIORITY_LABELS: Record<Priority, string> = { MUST: 'Must-have', NICE: 'Nice-to-have' };

@Component({
  selector: 'app-requirements-list',
  imports: [MatChipsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="matched-title" class="block">
      <h3 id="matched-title" class="title">Requirements you meet ({{ matched().length }})</h3>
      @if (matched().length) {
        <ul class="items">
          @for (m of matched(); track m.requirementId) {
            <li class="item">
              <div class="item-head">
                <span class="req">{{ m.requirement }}</span>
                <mat-chip-set [attr.aria-label]="'Status for ' + m.requirementId">
                  <mat-chip class="status" [class.met]="m.status === 'MET'" [class.partial]="m.status === 'PARTIAL'" disableRipple>
                    {{ statusLabel(m.status) }}
                  </mat-chip>
                  <mat-chip class="priority" disableRipple>{{ priorityLabel(m.priority) }}</mat-chip>
                </mat-chip-set>
              </div>
              <blockquote class="evidence" dir="auto">
                <span class="visually-hidden">Evidence from your CV: </span>“{{ m.cvEvidence }}”
              </blockquote>
            </li>
          }
        </ul>
      } @else {
        <p class="empty">No requirements could be confirmed from your CV.</p>
      }
    </section>

    <section aria-labelledby="gaps-title" class="block">
      <h3 id="gaps-title" class="title">Gaps ({{ gaps().length }})</h3>
      @if (gaps().length) {
        <ul class="items">
          @for (g of gaps(); track g.requirementId) {
            <li class="item">
              <div class="item-head">
                <span class="req">{{ g.requirement }}</span>
                <mat-chip-set [attr.aria-label]="'Priority for ' + g.requirementId">
                  <mat-chip class="priority" [class.must]="g.priority === 'MUST'" disableRipple>
                    {{ priorityLabel(g.priority) }}
                  </mat-chip>
                </mat-chip-set>
              </div>
              @if (g.note) {
                <p class="note">{{ g.note }}</p>
              }
            </li>
          }
        </ul>
      } @else {
        <p class="empty">No gaps found — your CV covers every listed requirement.</p>
      }
    </section>
  `,
  styles: `
    .block + .block { margin-top: var(--cv-space-5); }
    .title { font: var(--mat-sys-title-medium); margin: 0 0 var(--cv-space-3); }
    .items { list-style: none; padding: 0; margin: 0; display: grid; gap: 12px; }
    .item { padding: var(--cv-space-3) var(--cv-space-4); border-radius: var(--cv-radius-control); background: var(--mat-sys-surface-container-low); border: 1px solid var(--mat-sys-outline-variant); }
    .item-head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; justify-content: space-between; }
    .req { flex: 1 1 200px; min-width: 0; overflow-wrap: anywhere; font-weight: 500; }
    .evidence {
      margin: var(--cv-space-2) 0 0; padding: var(--cv-space-2) var(--cv-space-3); border-inline-start: 4px solid var(--mat-sys-primary); border-radius: 4px;
      background: var(--mat-sys-surface-container); font-style: italic; overflow-wrap: anywhere;
    }
    .note { margin: 8px 0 0; color: var(--mat-sys-on-surface-variant); overflow-wrap: anywhere; }
    .empty { color: var(--mat-sys-on-surface-variant); }
    mat-chip.met { --mat-chip-elevated-container-color: var(--mat-sys-primary-container); --mat-chip-label-text-color: var(--mat-sys-on-primary-container); }
    mat-chip.partial { --mat-chip-elevated-container-color: var(--mat-sys-tertiary-container); --mat-chip-label-text-color: var(--mat-sys-on-tertiary-container); }
    mat-chip.must { --mat-chip-elevated-container-color: var(--mat-sys-error-container); --mat-chip-label-text-color: var(--mat-sys-on-error-container); }
    .visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  `,
})
export class RequirementsListComponent {
  readonly matched = input.required<MatchedRequirement[]>();
  readonly gaps = input.required<Gap[]>();

  protected statusLabel(s: MatchStatus): string {
    return STATUS_LABELS[s] ?? s;
  }

  protected priorityLabel(p: Priority): string {
    return PRIORITY_LABELS[p] ?? p;
  }
}
