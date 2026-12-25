import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';

import { AnalysisStore } from '../../core/analysis.store';
import { UploadDropzoneComponent } from '../upload-dropzone/upload-dropzone.component';

export interface HowItWorksStep {
  title: string;
  text: string;
}

export const HOW_IT_WORKS: readonly HowItWorksStep[] = [
  { title: 'Upload your CV', text: 'A PDF or Word file up to 5 MB. Nothing is saved.' },
  { title: 'Paste the job', text: 'Add the full job description you want to apply for.' },
  { title: 'Get your fit and intro', text: 'See an explainable match score and a ready-to-send intro.' },
];

/** Home (FR-001): start a match right here, or go to the other tools. */
@Component({
  selector: 'app-hero',
  imports: [MatButtonModule, RouterLink, UploadDropzoneComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hero.component.html',
  styleUrl: './hero.component.scss',
})
export class HeroComponent {
  protected readonly store = inject(AnalysisStore);
  readonly start = output<void>();
  protected readonly steps = HOW_IT_WORKS;

  protected onJobInput(event: Event): void {
    this.store.setJobDescription((event.target as HTMLTextAreaElement).value);
  }
}
