import { ChangeDetectionStrategy, Component, computed, inject, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';

import { Change, ChangeType, CoverageStatus } from '../../../core/power/power.models';
import { PowerStore } from '../../../core/power/power.store';
import { groupItemText, plainTex } from '../../../core/power/tex-assembler';
import { DiffPart, wordDiff } from '../../../core/power/word-diff';
import { ErrorBannerComponent } from '../../../shared/error-banner/error-banner.component';
import { ProgressComponent } from '../../../shared/progress/progress.component';
import { PowerStep, powerStepForError } from '../power-steps';

export const POWER_PROGRESS_STEPS = [
  'Reading your LaTeX file',
  'Understanding the job requirements',
  'Tailoring your CV text',
  'Checking every change against your CV',
];

export const CHANGE_TYPE_LABELS: Record<ChangeType, string> = {
  REWORD: 'Reworded',
  SURFACE: 'Surfaced from your CV',
  SHORTEN: 'Shortened',
  REORDER: 'Reordered',
};

export const STATUS_LABELS: Record<CoverageStatus, string> = { MET: 'Met', PARTIAL: 'Partly met', GAP: 'Gap' };

/** One change ready for display (US2). */
export interface ChangeCard {
  change: Change;
  label: string;
  diff: DiffPart[];
  beforeOrder: string[];
  afterOrder: string[];
  requirements: { id: string; text: string }[];
}

/** Last step of /power: progress, errors, summary, change review and the tailored .tex download. */
@Component({
  selector: 'app-power-review-step',
  imports: [MatButtonModule, MatIconModule, MatSlideToggleModule, ErrorBannerComponent, ProgressComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './review-step.component.html',
  styleUrls: ['../../wizard/step.scss', './review-step.component.scss'],
})
export class PowerReviewStepComponent {
  protected readonly store = inject(PowerStore);
  protected readonly progressSteps = POWER_PROGRESS_STEPS;

  readonly fix = output<PowerStep>();
  readonly startOver = output<void>();

  readonly fixStep = computed(() => powerStepForError(this.store.error()?.code));
  readonly fixLabel = computed(() => (this.fixStep() === PowerStep.OPTION ? 'Choose another option' : 'Fix this'));
  readonly summary = computed(() => {
    const r = this.store.result();
    if (!r) return null;
    return {
      kept: this.store.keptCount(),
      total: r.changes.length,
      requirements: r.summary.totalRequirements,
      before: r.summary.addressedBefore,
      after: this.store.addressedAfter(),
      gaps: [...this.store.coverageAfter().values()].filter((s) => s === 'GAP').length,
      dropped: r.summary.droppedChanges,
    };
  });

  readonly cards = computed<ChangeCard[]>(() => {
    const r = this.store.result();
    if (!r) return [];
    const reqText = new Map(r.requirements.map((q) => [q.id, q.text]));
    return r.changes.map((change) => {
      const group = change.groupId ? r.document.groups.find((g) => g.id === change.groupId) : undefined;
      return {
        change,
        label: CHANGE_TYPE_LABELS[change.type] ?? change.type,
        diff: change.type === 'REORDER' ? [] : wordDiff(plainTex(change.before ?? ''), plainTex(change.after ?? '')),
        beforeOrder: group ? group.items.map((i) => groupItemText(r.document, i.id)) : [],
        afterOrder: group ? (change.order ?? []).map((id) => groupItemText(r.document, id)) : [],
        requirements: change.requirementIds.map((id) => ({ id, text: reqText.get(id) ?? id })),
      };
    });
  });

  /** Requirements the CV still can't fully meet with the accepted changes, with the AI's tip. */
  readonly gaps = computed(() => {
    const r = this.store.result();
    if (!r) return [];
    const after = this.store.coverageAfter();
    const tips = new Map(r.gaps.map((g) => [g.requirementId, g.suggestion]));
    return r.requirements
      .filter((q) => after.get(q.id) !== 'MET' && (after.get(q.id) === 'GAP' || tips.has(q.id)))
      .map((q) => ({
        id: q.id,
        text: q.text,
        status: after.get(q.id) as CoverageStatus,
        statusLabel: STATUS_LABELS[after.get(q.id) as CoverageStatus],
        suggestion: tips.get(q.id) ?? '',
      }));
  });

  protected isAccepted(id: string): boolean {
    return this.store.accepted().get(id) ?? false;
  }

  protected onFix(): void {
    const step = this.fixStep();
    if (step) this.fix.emit(step);
  }

  /** Saves the tailored file (built in the browser; nothing is uploaded again). */
  download(): void {
    const blob = new Blob([this.store.texOutput()], { type: 'application/x-tex;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = this.store.downloadName();
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }
}
