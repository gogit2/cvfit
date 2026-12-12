import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { BreakpointObserver } from '@angular/cdk/layout';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { map } from 'rxjs';

export interface StepperItem {
  id: string;
  title: string;
}

/** Below this width the stepper collapses to "Step N of M — Title" + a progress bar (FR-015). */
export const COMPACT_STEPPER_QUERY = '(max-width: 599.98px)';

/**
 * Presentational, accessible wizard stepper (research R3): `<nav aria-label="Progress"><ol>`,
 * current item `aria-current="step"`, reachable items are buttons, future items are plain text.
 */
@Component({
  selector: 'app-stepper',
  imports: [MatIconModule, MatProgressBarModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './stepper.component.html',
  styleUrl: './stepper.component.scss',
  host: { 'data-testid': 'stepper' },
})
export class StepperComponent {
  readonly steps = input.required<readonly StepperItem[]>();
  readonly current = input.required<string>();
  /** Steps shown as done (check mark). */
  readonly completed = input<ReadonlySet<string> | readonly string[]>(new Set<string>());
  /** Steps that may be opened (rendered as buttons). Defaults to the completed steps. */
  readonly reachable = input<ReadonlySet<string> | readonly string[] | null>(null);
  /** Disables navigation (e.g. while an analysis runs). */
  readonly disabled = input(false);
  readonly goTo = output<string>();

  private readonly breakpoints = inject(BreakpointObserver);
  readonly compact = toSignal(this.breakpoints.observe(COMPACT_STEPPER_QUERY).pipe(map((s) => s.matches)), {
    initialValue: false,
  });

  protected readonly index = computed(() => this.steps().findIndex((s) => s.id === this.current()));
  protected readonly currentTitle = computed(() => this.steps()[this.index()]?.title ?? '');
  protected readonly percent = computed(() =>
    this.steps().length ? Math.round(((this.index() + 1) / this.steps().length) * 100) : 0,
  );

  private readonly completedSet = computed(() => new Set(this.completed()));
  private readonly reachableSet = computed(() => {
    const r = this.reachable();
    return r === null ? this.completedSet() : new Set(r);
  });

  protected isCompleted(id: string): boolean {
    return this.completedSet().has(id);
  }

  protected isReachable(id: string): boolean {
    return id !== this.current() && this.reachableSet().has(id);
  }

  protected select(id: string): void {
    if (!this.disabled() && this.isReachable(id)) this.goTo.emit(id);
  }
}
