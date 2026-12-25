import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, inject, signal } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';

import { AnalysisOptionId } from '../../core/api.models';
import { JobHandoffService } from '../../core/job-handoff.service';
import { searchLink } from '../../core/jobs/board-links';
import { MergedJob, filterJobs, mergeJobs } from '../../core/jobs/job-merge';
import { BOARD_NAMES, Board, BoardChoice, BoardInfo, FitLabel, ItemType, JobSession } from '../../core/jobs/jobs.models';
import { JobsStore, MAX_TERMS } from '../../core/jobs/jobs.store';
import { ErrorBannerComponent } from '../../shared/error-banner/error-banner.component';
import { StepperComponent, StepperItem } from '../../shared/stepper/stepper.component';
import { OptionPickerComponent } from '../option-picker/option-picker.component';
import { UploadDropzoneComponent } from '../upload-dropzone/upload-dropzone.component';
import { CONTACT_DETAILS_NOTE, consentTextFor, trainingConsentLabelFor } from '../wizard/option-step/option-step.component';

export enum JobsStep {
  CV = 'CV',
  SEARCH = 'SEARCH',
  BOARDS = 'BOARDS',
  RESULTS = 'RESULTS',
}

const TITLES: Record<JobsStep, string> = {
  [JobsStep.CV]: 'Your CV',
  [JobsStep.SEARCH]: 'Search words',
  [JobsStep.BOARDS]: 'Job boards',
  [JobsStep.RESULTS]: 'Jobs',
};

const LABELS: Record<FitLabel, string> = {
  STRONG_FIT: 'Strong fit',
  MAYBE: 'Maybe',
  NO_FIT: 'No fit',
  NOT_CHECKED: 'Not checked',
};

/** Route /jobs — find jobs that fit the CV (spec 005). */
@Component({
  selector: 'app-jobs-page',
  imports: [
    RouterLink,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    ErrorBannerComponent,
    OptionPickerComponent,
    StepperComponent,
    UploadDropzoneComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './jobs.page.html',
  styleUrls: ['../wizard/step.scss', './jobs.page.scss'],
})
export class JobsPage {
  protected readonly store = inject(JobsStore);
  private readonly router = inject(Router);
  private readonly handoff = inject(JobHandoffService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly Step = JobsStep;
  protected readonly titles = TITLES;
  protected readonly names = BOARD_NAMES;
  protected readonly labels = LABELS;
  protected readonly fitLabels = Object.keys(LABELS) as FitLabel[];
  protected readonly contactNote = CONTACT_DETAILS_NOTE;
  protected readonly maxTerms = MAX_TERMS;

  /** Coming back from Match or Power shows the results again. */
  readonly current = signal<JobsStep>(this.store.sessions().length ? JobsStep.RESULTS : JobsStep.CV);
  readonly boardFilter = signal<Board | null>(null);
  readonly typeFilter = signal<ItemType | null>(null);
  readonly labelFilter = signal<FitLabel | null>(null);
  readonly showNoFit = signal(false);

  readonly steps: StepperItem[] = Object.values(JobsStep).map((id) => ({ id, title: TITLES[id] }));
  readonly reachable = computed(() => {
    const out = [JobsStep.CV];
    if (this.store.plan()) out.push(JobsStep.SEARCH);
    if (this.store.plan() && this.store.terms().length) out.push(JobsStep.BOARDS);
    if (this.store.sessions().length) out.push(JobsStep.RESULTS);
    return out;
  });
  readonly completed = computed(() => {
    const at = this.steps.findIndex((s) => s.id === this.current());
    return this.steps.slice(0, at).map((s) => s.id);
  });

  readonly merged = computed(() => mergeJobs(this.store.entries()));
  readonly shown = computed(() =>
    filterJobs(this.merged(), {
      board: this.boardFilter(),
      type: this.typeFilter(),
      label: this.labelFilter(),
      showNoFit: this.showNoFit(),
    }),
  );
  readonly noFitCount = computed(() => this.merged().filter((j) => j.best.label === 'NO_FIT').length);
  readonly foundBoards = computed(() => [...new Set(this.store.entries().map((e) => e.board))]);
  readonly consentText = computed(() => consentTextFor(this.store.selectedOption()));
  readonly trainingLabel = computed(() => {
    const o = this.store.selectedOption();
    return o ? trainingConsentLabelFor(o).replace('the job description', 'the jobs found') : '';
  });
  /** Plain links for people without the extension (FR-008). */
  readonly links = computed(() =>
    this.store.selectedChoices().flatMap((c) =>
      c.types.flatMap((type) =>
        this.store.terms().map((term) => ({
          label: `${BOARD_NAMES[c.board]} ${type === 'AD' ? 'job ads' : 'posts'}: ${term}`,
          url: searchLink(c.board, type, term, this.store.location().trim()),
        })),
      ),
    ),
  );

  constructor() {
    if (this.store.optionsStatus() === 'idle') this.store.loadOptions();
    void this.store.checkExtension();
    // The user may just have changed the extension's settings in another tab.
    const window = inject(DOCUMENT).defaultView!;
    const recheck = () => void this.store.checkExtension();
    window.addEventListener('focus', recheck);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('focus', recheck);
      // Windows never keep working on a page the user has left.
      this.store.stopAll();
    });
  }

  protected goTo(id: string): void {
    this.current.set(id as JobsStep);
    // Screen readers start at the new step.
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>('.step-heading')?.focus(), { injector: this.injector });
  }

  protected onOption(id: AnalysisOptionId): void {
    this.store.selectOption(id);
  }

  protected suggest(): void {
    this.store.requestPlan(() => this.goTo(JobsStep.SEARCH));
  }

  protected addTerm(input: HTMLInputElement): void {
    this.store.addTerm(input.value);
    input.value = '';
  }

  protected info(board: Board): BoardInfo | undefined {
    return this.store.plan()?.boards.find((b) => b.board === board);
  }

  protected toggleType(c: BoardChoice, type: ItemType, on: boolean): void {
    this.store.updateChoice(c.board, { types: on ? [...c.types, type] : c.types.filter((t) => t !== type) });
  }

  protected setMinutes(c: BoardChoice, event: Event): void {
    this.store.updateChoice(c.board, { minutes: (event.target as HTMLInputElement).valueAsNumber });
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected start(): void {
    this.store.start();
    if (this.store.sessions().length) this.goTo(JobsStep.RESULTS);
  }

  protected timeLeft(s: JobSession): string {
    if (s.deadline === null || s.status === 'DONE' || s.status === 'FAILED') return '';
    const left = Math.max(0, Math.ceil((s.deadline - this.store.now()) / 1000));
    return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} left`;
  }

  protected otherSources(job: MergedJob) {
    return job.sources.filter((s) => s !== job.best && s.url !== job.best.url);
  }

  protected match(job: MergedJob): void {
    this.handoff.set(this.jobText(job), this.store.cvFile());
    void this.router.navigateByUrl('/');
  }

  protected power(job: MergedJob): void {
    this.handoff.set(this.jobText(job));
    void this.router.navigateByUrl('/power');
  }

  protected newSearch(): void {
    this.store.reset();
    this.goTo(JobsStep.CV);
  }

  private jobText(job: MergedJob): string {
    const { title, company, place, text } = job.best;
    const head = [title, company, place].filter((x): x is string => !!x && !text.includes(x));
    return [...head, text].join('\n');
  }
}
