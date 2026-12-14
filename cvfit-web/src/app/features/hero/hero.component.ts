import { ChangeDetectionStrategy, Component, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';

export interface HowItWorksStep {
  icon: string;
  title: string;
  text: string;
}

export const HOW_IT_WORKS: readonly HowItWorksStep[] = [
  { icon: 'upload_file', title: 'Upload your CV', text: 'A PDF or Word file up to 5 MB. Nothing is saved.' },
  { icon: 'description', title: 'Paste the job', text: 'Add the full job description you want to apply for.' },
  { icon: 'insights', title: 'Get your fit and intro', text: 'See an explainable match score and a ready-to-send intro.' },
];

/** Landing hero (FR-001). */
@Component({
  selector: 'app-hero',
  imports: [MatButtonModule, MatIconModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hero.component.html',
  styleUrl: './hero.component.scss',
})
export class HeroComponent {
  readonly start = output<void>();
  protected readonly steps = HOW_IT_WORKS;
}
