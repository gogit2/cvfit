import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import { AnalysisStore } from '../../core/analysis.store';
import { JobHandoffService } from '../../core/job-handoff.service';
import { STEP_TITLES, WizardStep, WizardStore } from '../../core/wizard.store';
import { StepperComponent, StepperItem } from '../../shared/stepper/stepper.component';
import { HeroComponent } from '../hero/hero.component';
import { JobStepComponent } from './job-step/job-step.component';
import { OptionStepComponent } from './option-step/option-step.component';
import { ResultsStepComponent } from './results-step/results-step.component';
import { RunStepComponent } from './run-step/run-step.component';
import { UploadStepComponent } from './upload-step/upload-step.component';

/**
 * Wizard shell (replaces the single-page home): hero, then stepper + one step at a time with
 * Back/Next. On every step change focus moves to the step's h2 and a polite live region
 * announces "Step N of M: {heading}" (FR-014).
 */
@Component({
  selector: 'app-wizard',
  imports: [
    MatButtonModule,
    MatIconModule,
    StepperComponent,
    HeroComponent,
    UploadStepComponent,
    JobStepComponent,
    OptionStepComponent,
    RunStepComponent,
    ResultsStepComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './wizard.component.html',
  styleUrl: './wizard.component.scss',
})
export class WizardComponent {
  protected readonly wizard = inject(WizardStore);
  protected readonly store = inject(AnalysisStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly Step = WizardStep;
  protected readonly current = this.wizard.current;

  readonly stepItems = computed<StepperItem[]>(() =>
    this.wizard.visibleSteps().map((id) => ({ id, title: STEP_TITLES[id] })),
  );
  readonly completedIds = computed(() => [...this.wizard.completed()]);
  readonly reachableIds = computed(() => [...this.wizard.reachable()]);

  /** Back is offered on every step except the first. */
  readonly showBack = computed(() => this.current() !== WizardStep.UPLOAD && this.current() !== WizardStep.HERO);
  /** Next is the primary action on the upload and job steps; later steps have their own. */
  readonly showNext = computed(() => this.current() === WizardStep.UPLOAD || this.current() === WizardStep.JOB);

  /** Text of the polite live region. */
  readonly announcement = signal('');

  constructor() {
    if (this.store.optionsStatus() === 'idle') this.store.loadOptions();
    // A job sent from job search (spec 005 US5): start fresh with it filled in.
    const handoff = inject(JobHandoffService);
    const jd = handoff.take();
    const cv = handoff.takeCv();
    if (jd) {
      this.wizard.startOver();
      this.store.setCvFile(cv);
      this.store.setJobDescription(jd);
    }

    let first = true;
    effect(() => {
      const step = this.current();
      untracked(() => {
        if (step === WizardStep.HERO) {
          this.announcement.set('');
          first = false;
          return;
        }
        const total = this.wizard.visibleSteps().length;
        const position = this.wizard.position();
        this.announcement.set(`Step ${position} of ${total}: ${STEP_TITLES[step]}`);
        const moveFocus = !first;
        first = false;
        if (!moveFocus) return;
        afterNextRender(
          () => {
            const heading = this.host.nativeElement.querySelector<HTMLElement>('.step-heading');
            heading?.focus();
            heading?.scrollIntoView?.({ block: 'nearest' });
          },
          { injector: this.injector },
        );
      });
    });
  }

  protected goTo(id: string): void {
    this.wizard.goTo(id as WizardStep);
  }
}
