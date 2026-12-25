import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import { AnalysisStore } from '../../../core/analysis.store';
import { JobHandoffService } from '../../../core/job-handoff.service';
import { STEP_TITLES, WizardStep, WizardStore, fixActionLabel } from '../../../core/wizard.store';
import { ErrorBannerComponent } from '../../../shared/error-banner/error-banner.component';
import { ProgressComponent } from '../../../shared/progress/progress.component';
import { IntroPanelComponent } from '../../intro-panel/intro-panel.component';
import { CategoryBreakdownComponent } from '../../results/category-breakdown/category-breakdown.component';
import { MissingKeywordsComponent } from '../../results/missing-keywords/missing-keywords.component';
import { RequirementsListComponent } from '../../results/requirements-list/requirements-list.component';
import { ScoreSummaryComponent } from '../../results/score-summary/score-summary.component';
import { SuggestionsListComponent } from '../../results/suggestions-list/suggestions-list.component';

/** Results step — "Your CV fit": progress, errors with "Fix this", result cards and the intro. */
@Component({
  selector: 'app-results-step',
  imports: [
    MatButtonModule,
    MatIconModule,
    ErrorBannerComponent,
    ProgressComponent,
    ScoreSummaryComponent,
    CategoryBreakdownComponent,
    RequirementsListComponent,
    SuggestionsListComponent,
    MissingKeywordsComponent,
    IntroPanelComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './results-step.component.html',
  styleUrls: ['../step.scss', './results-step.component.scss'],
})
export class ResultsStepComponent {
  protected readonly store = inject(AnalysisStore);
  protected readonly wizard = inject(WizardStore);
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  private readonly handoff = inject(JobHandoffService);
  protected readonly title = STEP_TITLES[WizardStep.RESULTS];

  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  readonly hasResult = computed(() => this.store.status() === 'success' && !!this.store.result());
  readonly error = computed(() => (this.store.status() === 'error' ? this.store.error() : null));
  readonly fixStep = computed(() => this.wizard.stepForError(this.error()?.code));
  readonly fixLabel = computed(() => fixActionLabel(this.fixStep(), this.error()?.code));

  constructor() {
    // When results arrive, move focus to the step heading so screen readers start there.
    effect(() => {
      if (!this.hasResult()) return;
      afterNextRender(() => this.heading()?.nativeElement.focus(), { injector: this.injector });
    });
  }

  protected fix(): void {
    const step = this.fixStep();
    if (step) this.wizard.openForFix(step);
  }

  /** US4 (spec 004): open Power my CV with this job description filled in. */
  protected powerMyCv(): void {
    this.handoff.set(this.store.jobDescription());
    void this.router.navigateByUrl('/power');
  }

  protected startOver(): void {
    this.wizard.startOver();
  }
}
