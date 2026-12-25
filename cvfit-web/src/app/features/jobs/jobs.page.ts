import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, inject, linkedSignal, signal } from '@angular/core';
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';

import { AnalysisOptionId } from '../../core/api.models';
import { JobHandoffService } from '../../core/job-handoff.service';
import { isPostSearch, searchLink } from '../../core/jobs/board-links';
import { DATE_RANGES } from '../../core/jobs/job-age';
import { MergedJob, filterJobs, jobTitle, mergeJobs } from '../../core/jobs/job-merge';
import { BOARD_NAMES, Board, BoardChoice, BoardInfo, FIT_NAMES, FitLabel, ItemType, JobSession, SearchMode } from '../../core/jobs/jobs.models';
import { jobsSheet, jobsSheetName } from '../../core/jobs/jobs-sheet';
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
  [JobsStep.CV]: 'Start',
  [JobsStep.SEARCH]: 'Search words',
  [JobsStep.BOARDS]: 'Job boards',
  [JobsStep.RESULTS]: 'Jobs',
};

const WHY_TITLES: Record<FitLabel, string> = {
  STRONG_FIT: 'Why it fits you',
  MAYBE: 'Why it might fit you',
  NO_FIT: "Why it doesn't fit you",
  NOT_CHECKED: 'Not checked',
};

/** Route /jobs — find jobs that fit the CV (spec 005). */
@Component({
  selector: 'app-jobs-page',
  imports: [
    NgTemplateOutlet,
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
  styleUrls: ['../wizard/step.scss', './jobs.page.scss', './jobs-inbox.scss'],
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
  protected readonly labels = FIT_NAMES;
  protected readonly ranges = DATE_RANGES;
  protected readonly whyTitles = WHY_TITLES;
  protected readonly contactNote = CONTACT_DETAILS_NOTE;
  protected readonly maxTerms = MAX_TERMS;

  /** Coming back from Match or Power shows the results again. */
  readonly current = signal<JobsStep>(this.store.sessions().length ? JobsStep.RESULTS : JobsStep.CV);
  readonly boardFilter = signal<Board | null>(null);
  readonly typeFilter = signal<ItemType | null>(null);
  readonly labelFilter = signal<FitLabel | null>(null);
  /** Phones show either the list or one job. */
  readonly reading = signal(false);

  /** Typed titles are entered in the first step, so that way has no separate search step. */
  readonly steps = computed<StepperItem[]>(() =>
    Object.values(JobsStep)
      .filter((id) => id !== JobsStep.SEARCH || this.store.mode() === 'CV')
      .map((id) => ({ id, title: TITLES[id] })),
  );
  readonly reachable = computed(() => {
    const out = [JobsStep.CV];
    if (this.store.plan() && this.store.mode() === 'CV') out.push(JobsStep.SEARCH);
    if (this.store.plan() && this.store.terms().length) out.push(JobsStep.BOARDS);
    if (this.store.sessions().length) out.push(JobsStep.RESULTS);
    return out;
  });
  readonly completed = computed(() => {
    const at = this.steps().findIndex((s) => s.id === this.current());
    return this.steps().slice(0, at).map((s) => s.id);
  });

  readonly merged = computed(() => mergeJobs(this.store.entries()));
  readonly shown = computed(() =>
    filterJobs(this.merged(), {
      board: this.boardFilter(),
      type: this.typeFilter(),
      label: this.labelFilter(),
      showNoFit: false,
    }),
  );
  /** Fit filters that have jobs. "All" leaves out the no-fit jobs, which have their own button. */
  readonly fitChips = computed(() => {
    const jobs = this.merged();
    const count = (l: FitLabel) => jobs.filter((j) => j.best.label === l).length;
    const all: { label: FitLabel | null; text: string; count: number }[] = [
      { label: null, text: 'All', count: jobs.length - count('NO_FIT') },
    ];
    for (const label of Object.keys(FIT_NAMES) as FitLabel[]) {
      if (count(label) || this.labelFilter() === label) all.push({ label, text: FIT_NAMES[label], count: count(label) });
    }
    return all;
  });
  /** Stays on the job being read while new jobs arrive and reorder the list. */
  private readonly selectedKey = linkedSignal<MergedJob[], string | null>({
    source: this.shown,
    computation: (jobs, previous) =>
      jobs.find((j) => j.key === previous?.value)?.key ?? jobs[0]?.key ?? null,
  });
  readonly selected = computed(() => this.shown().find((j) => j.key === this.selectedKey()) ?? null);
  readonly foundTypes = computed(() => [...new Set(this.store.entries().map((e) => e.type))]);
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
          url: searchLink(c.board, type, term, this.store.location().trim(), this.store.days()),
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
    this.focus('.step-heading');
  }

  protected onOption(id: AnalysisOptionId): void {
    this.store.selectOption(id);
  }

  protected setMode(mode: SearchMode): void {
    this.store.setMode(mode);
  }

  protected useTitles(): void {
    this.store.useTitles(() => this.goTo(JobsStep.BOARDS));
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

  protected readonly titleOf = jobTitle;
  protected readonly isPostSearch = isPostSearch;

  /** Board and date. A missing date is said only when the user asked for a time range. */
  protected boardAndDate(job: MergedJob): string {
    const date = job.best.date ?? 'no date shown';
    return [BOARD_NAMES[job.best.board], date].filter(Boolean).join(', ');
  }

  /** Saves the jobs in the list, as filtered, to an Excel file made in the browser. */
  protected download(): void {
    const now = new Date();
    const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    const url = URL.createObjectURL(new Blob([jobsSheet(this.shown(), now)], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = jobsSheetName(now);
    link.click();
    // Give the browser time to start the download.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  protected whereOf(job: MergedJob): string {
    const { author, company, place } = job.best;
    return [company ?? (author ? `Posted by ${author}` : null), place].filter(Boolean).join(', ');
  }

  protected open(job: MergedJob): void {
    this.selectedKey.set(job.key);
    this.reading.set(true);
    this.focus('#job-title');
  }

  protected backToList(): void {
    this.reading.set(false);
    this.focus('.job[aria-current]');
  }

  protected otherSources(job: MergedJob) {
    return job.sources.filter((s) => s !== job.best && s.url !== job.best.url);
  }

  protected match(job: MergedJob): void {
    this.handoff.set(this.jobText(job), this.store.judged() ? this.store.cvFile() : null);
    void this.router.navigateByUrl('/');
  }

  protected power(job: MergedJob): void {
    this.handoff.set(this.jobText(job));
    void this.router.navigateByUrl('/power');
  }

  protected newSearch(): void {
    this.store.reset();
    this.boardFilter.set(null);
    this.typeFilter.set(null);
    this.labelFilter.set(null);
    this.reading.set(false);
    this.goTo(JobsStep.CV);
  }

  private focus(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), { injector: this.injector });
  }

  private jobText(job: MergedJob): string {
    const { title, company, place, text } = job.best;
    const head = [title, company, place].filter((x): x is string => !!x && !text.includes(x));
    return [...head, text].join('\n');
  }
}
