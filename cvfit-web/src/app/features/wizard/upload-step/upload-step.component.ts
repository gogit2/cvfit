import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { AnalysisStore } from '../../../core/analysis.store';
import { STEP_TITLES, WizardStep } from '../../../core/wizard.store';
import { UploadDropzoneComponent } from '../../upload-dropzone/upload-dropzone.component';

/** Step 1 — "Upload your CV" (drop zone, FR-012). */
@Component({
  selector: 'app-upload-step',
  imports: [UploadDropzoneComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="step" data-testid="step-upload" aria-labelledby="step-upload-title">
      <h2 id="step-upload-title" class="step-heading" tabindex="-1">{{ title }}</h2>
      <p class="step-lead">Your CV is used only for this analysis and is never saved.</p>
      <app-upload-dropzone [file]="store.cvFile()" (fileChange)="store.setCvFile($event)" />
    </section>
  `,
  styleUrl: '../step.scss',
})
export class UploadStepComponent {
  protected readonly store = inject(AnalysisStore);
  protected readonly title = STEP_TITLES[WizardStep.UPLOAD];
}
