import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { AnalysisStore } from '../../../core/analysis.store';
import { STEP_TITLES, WizardStep } from '../../../core/wizard.store';
import { ManualFlowComponent } from '../../manual-flow/manual-flow.component';

/** "Run it with your AI" — manual options only: copy prompt, open in Claude, paste the answer. */
@Component({
  selector: 'app-run-step',
  imports: [ManualFlowComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="step" data-testid="step-run" aria-labelledby="step-run-title">
      <h2 id="step-run-title" class="step-heading" tabindex="-1">{{ title }}</h2>
      <app-manual-flow [embedded]="true" />
    </section>
  `,
  styleUrl: '../step.scss',
})
export class RunStepComponent {
  protected readonly store = inject(AnalysisStore);
  protected readonly title = STEP_TITLES[WizardStep.RUN_WITH_AI];
}
