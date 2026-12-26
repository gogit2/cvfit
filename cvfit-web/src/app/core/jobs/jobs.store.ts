import { Injectable, InjectionToken, computed, inject, signal } from '@angular/core';
import { Subscription, firstValueFrom } from 'rxjs';

import { AnalysisOption, AnalysisOptionId, ApiError } from '../api.models';
import { ApiService } from '../api.service';
import { withOptionName } from '../error-messages';
import { ExtensionBridge } from './extension-bridge.service';
import { ApiKeyStore } from '../api-key.store';
import { DATE_RANGES, MAX_DAYS, isTooOld } from './job-age';
import { JobsApiService } from './jobs-api.service';
import { isPostSearch } from './board-links';
import { matchPlace } from './place-match';
import { matchTitle } from './title-match';
import { MAX_PAGES, MAX_STEPS, nextStep } from './next-step';
import {
  AgentStep,
  BOARD_NAMES,
  Board,
  BoardChoice,
  BoardInfo,
  ExtensionReply,
  FoundItem,
  ItemType,
  JobEntry,
  JobSession,
  Judgement,
  SearchMode,
  SearchPlan,
} from './jobs.models';

export const JOBS_DELAY = new InjectionToken<(ms: number) => Promise<void>>('JOBS_DELAY', {
  providedIn: 'root',
  factory: () => (ms: number) => new Promise<void>((r) => setTimeout(r, ms)),
});

/** The loop needs many fast answers, so only the hosted options are offered (FR-030). */
export const JOB_OPTION_IDS: readonly AnalysisOptionId[] = ['CLAUDE', 'GEMINI', 'GROQ'];
export const MAX_TERMS = 6;
const HEARTBEAT_MS = 5000;
const ASSISTED_READ_MS = 3000;

const PAUSE_TEXT: Record<string, string> = {
  LOGIN: 'The board asks you to log in. Log in inside its window if you want to, then continue. Or stop this board.',
  CAPTCHA: 'The board wants to check that you are human. Complete the check in its window, then continue.',
  BLOCKED: 'The board blocked this window. CVFit will not try to get around it. You can stop this board.',
  LEFT_BOARD: 'The window left the job board. Go back to the board in that window, then continue.',
};
/** Shown while the user searches and scrolls, so an empty list is never silent. */
const NOTE_TEXT = {
  NOTHING_SEEN: "CVFit can't see any results in this window yet. Check that results are showing, then scroll down.",
  OTHER_PAGE: 'This is not a search page. Search for jobs in that window and open the results.',
};
const CLOSE_TEXT: Record<string, string> = {
  TIME_UP: 'Time is up.',
  STOPPED: 'Finished.',
  WINDOW_CLOSED: 'The window was closed.',
  PAGE_GONE: 'CVFit lost contact with this window.',
};
const ERROR_TEXT: Record<string, string> = {
  NO_PRIVATE_ACCESS: 'The extension is not allowed in private windows yet. See the setup help, then start again.',
  NO_SITE_ACCESS: 'The extension has no access to this board yet. See the setup help, then start again.',
  PAGE_UNREADABLE: "CVFit couldn't read this board's page.",
  BAD_REQUEST: "The extension refused this step, so CVFit stopped this board.",
};
const ONLY_OLDER = 'Every job here was older than you asked for. Try a longer time range.';
const ONLY_ABROAD = 'The jobs here were in other countries. Try another place or a longer time range.';
const ONLY_UNRELATED = 'No post here offers the job titles you typed. Try other titles or a longer time range.';
/** Checks in a row before CVFit gives up on a board. */
const MAX_CHECKS = 3;
const CHECK_REPEATS = 'The board kept asking for a check or blocking the window, so CVFit stopped here. Jobs found so far are kept.';
/** Reads in a row without a fitting post before the next search. */
const DRY_READS = 3;
/** Enough for the longest time limit. */
const AI_BATCH = 10;
const MAX_GUIDED_STEPS = 300;
const NOTHING_FOUND = 'No jobs could be read here. The board may need a login, have no results, or have changed its pages.';

/**
 * Job search state and the search loop (spec 005, research R3). Everything lives in page memory;
 * the extension only performs steps, the backend only judges, and this store connects them.
 */
@Injectable({ providedIn: 'root' })
export class JobsStore {
  private readonly api = inject(JobsApiService);
  private readonly keys = inject(ApiKeyStore);
  private readonly optionsApi = inject(ApiService);
  private readonly bridge = inject(ExtensionBridge);
  private readonly delay = inject(JOBS_DELAY);

  private readonly _mode = signal<SearchMode>('CV');
  /** Whether the jobs on screen are judged by an AI; set when a search starts. */
  private readonly _judged = signal(true);
  private readonly _options = signal<AnalysisOption[]>([]);
  private readonly _optionsStatus = signal<'idle' | 'loading' | 'success' | 'error'>('idle');
  private readonly _optionId = signal<AnalysisOptionId | null>(null);
  private readonly _cvFile = signal<File | null>(null);
  private readonly _consent = signal(false);
  private readonly _trainingConsent = signal(false);
  private readonly _planning = signal(false);
  private readonly _error = signal<ApiError | null>(null);
  private readonly _plan = signal<SearchPlan | null>(null);
  private readonly _terms = signal<string[]>([]);
  private readonly _location = signal('');
  private readonly _days = signal(MAX_DAYS);
  private readonly _choices = signal<BoardChoice[]>([]);
  private readonly _extension = signal<'unknown' | 'missing' | 'no-private' | 'ready'>('unknown');
  private readonly _allowed = signal<Board[]>([]);
  private readonly _sessions = signal<JobSession[]>([]);
  private readonly _entries = signal<JobEntry[]>([]);
  private readonly _now = signal(Date.now());

  readonly mode = this._mode.asReadonly();
  readonly judged = this._judged.asReadonly();
  readonly options = this._options.asReadonly();
  readonly optionsStatus = this._optionsStatus.asReadonly();
  readonly selectedOption = computed(() => this._options().find((o) => o.id === this._optionId()) ?? null);
  readonly cvFile = this._cvFile.asReadonly();
  readonly consent = this._consent.asReadonly();
  readonly trainingConsent = this._trainingConsent.asReadonly();
  readonly planning = this._planning.asReadonly();
  readonly error = this._error.asReadonly();
  readonly plan = this._plan.asReadonly();
  readonly terms = this._terms.asReadonly();
  readonly location = this._location.asReadonly();
  /** Only jobs posted in the last N days, at most 90. */
  readonly days = this._days.asReadonly();
  readonly choices = this._choices.asReadonly();
  readonly extension = this._extension.asReadonly();
  readonly sessions = this._sessions.asReadonly();
  readonly entries = this._entries.asReadonly();
  readonly now = this._now.asReadonly();

  readonly canPlan = computed(() => {
    const o = this.selectedOption();
    return (
      !!o?.available &&
      this.keys.ready(o) &&
      !!this._cvFile() &&
      this._consent() &&
      (!o.requiresTrainingConsent || this._trainingConsent()) &&
      !this._planning()
    );
  });
  readonly canUseTitles = computed(() => this._terms().length > 0 && !this._planning());
  readonly running = computed(() => this._sessions().some((s) => s.status !== 'DONE' && s.status !== 'FAILED'));
  readonly selectedChoices = computed(() => this._choices().filter((c) => c.selected));
  /** What still stops Start, in plain words; null when ready. */
  readonly startProblem = computed(() => {
    const chosen = this.selectedChoices();
    if (this._terms().length === 0) return 'Add at least one search.';
    // The AI can be changed after the plan was made; that takes the consent back.
    if (this._mode() === 'CV' && (!this._consent() || (this.selectedOption()?.requiresTrainingConsent && !this._trainingConsent()))) {
      return 'Agree to how your CV is used, in the first step.';
    }
    const option = this.selectedOption();
    if (this._mode() === 'CV' && option && !this.keys.ready(option)) return `Enter your ${option.name} API key, in the first step.`;
    if (chosen.length === 0) return 'Choose at least one job board.';
    if (chosen.some((c) => c.types.length === 0)) return 'Choose job ads, posts or both for each board.';
    if (chosen.some((c) => !(c.minutes >= 1 && c.minutes <= 30))) return 'Set each time limit from 1 to 30 minutes.';
    if (chosen.some((c) => c.mode === 'OWN_ACCOUNT' && !c.accountConsent)) {
      return 'Accept the account warning, or choose a private window.';
    }
    if (this._extension() === 'missing') return 'Install the CVFit extension to start.';
    if (this._extension() === 'no-private' && chosen.some((c) => c.mode === 'INCOGNITO')) {
      return 'Allow the extension in private windows to start.';
    }
    if (this._extension() === 'unknown') return 'Checking the extension…';
    const closed = chosen.filter((c) => !this._allowed().includes(c.board)).map((c) => BOARD_NAMES[c.board]);
    return closed.length ? `Allow the extension on ${closed.join(', ')} to start.` : null;
  });

  private planSub?: Subscription;
  private runId = 0;
  private timers: ReturnType<typeof setInterval>[] = [];
  private readonly resumers = new Map<string, () => void>();

  loadOptions(): void {
    this._optionsStatus.set('loading');
    this.optionsApi.getOptions().subscribe({
      next: (list) => {
        const usable = (Array.isArray(list) ? list : []).filter((o) => JOB_OPTION_IDS.includes(o.id));
        this._options.set(usable);
        const available = usable.filter((o) => o.available);
        this._optionId.set((available.find((o) => o.id === this._optionId()) ?? available[0])?.id ?? null);
        this._optionsStatus.set('success');
      },
      error: () => {
        this._options.set([]);
        this._optionId.set(null);
        this._optionsStatus.set('error');
      },
    });
  }

  async checkExtension(): Promise<void> {
    const reply = await this.bridge.send({ type: 'PING' });
    if (reply?.type === 'PONG') {
      const access = await this.bridge.send({ type: 'CHECK_ACCESS', boards: Object.keys(BOARD_NAMES) as Board[] });
      this._allowed.set(access?.type === 'ACCESS' ? access.allowed : []);
    }
    this._extension.set(reply?.type !== 'PONG' ? 'missing' : reply.privateAllowed ? 'ready' : 'no-private');
  }

  /** Opens the extension's own page, where board access is given. */
  openSetup(): void {
    void this.bridge.send({ type: 'OPEN_SETUP' });
  }

  setCvFile(file: File | null): void {
    this._cvFile.set(file);
  }

  /** Starts over with the other way to search; the location and time range are kept. */
  setMode(mode: SearchMode): void {
    if (mode === this._mode() || this.running()) return;
    this.planSub?.unsubscribe();
    this._mode.set(mode);
    this._planning.set(false);
    this._error.set(null);
    this._plan.set(null);
    this._terms.set([]);
    this._choices.set([]);
  }

  selectOption(id: AnalysisOptionId): void {
    if (id === this._optionId()) return;
    this._optionId.set(id);
    // The named recipient changed: consents must be given again.
    this._consent.set(false);
    this._trainingConsent.set(false);
  }

  setConsent(value: boolean): void {
    this._consent.set(value);
  }

  setTrainingConsent(value: boolean): void {
    this._trainingConsent.set(value);
  }

  setLocation(value: string): void {
    this._location.set(value.slice(0, 100));
  }

  setDays(value: number): void {
    if (DATE_RANGES.some((r) => r.days === value)) this._days.set(value);
  }

  addTerm(raw: string): void {
    const term = raw.replace(/\s+/g, ' ').trim().slice(0, 80);
    const known = this._terms().some((t) => t.toLowerCase() === term.toLowerCase());
    if (term.length >= 2 && !known && this._terms().length < MAX_TERMS) this._terms.update((t) => [...t, term]);
  }

  removeTerm(term: string): void {
    this._terms.update((t) => t.filter((x) => x !== term));
  }

  updateChoice(board: BoardChoice['board'], change: Partial<BoardChoice>): void {
    this._choices.update((list) =>
      list.map((c) => {
        if (c.board !== board) return c;
        const next = { ...c, ...change };
        return next.mode === 'INCOGNITO' ? { ...next, accountConsent: false } : next;
      }),
    );
  }

  clearError(): void {
    this._error.set(null);
  }

  /** CV → suggested search words. */
  requestPlan(onDone?: () => void): void {
    const file = this._cvFile();
    const option = this.selectedOption();
    if (!this.canPlan() || !file || !option) return;
    this.planSub?.unsubscribe();
    this._planning.set(true);
    this._error.set(null);
    this.planSub = this.api.plan(file, true, option.id, this._trainingConsent()).subscribe({
      next: (plan) => {
        this._plan.set(plan);
        this._terms.set(plan.searchTerms.slice(0, MAX_TERMS));
        this.offer(plan.boards);
        this._planning.set(false);
        onDone?.();
      },
      error: (err: ApiError) => {
        this._error.set(withOptionName(err, option.id, () => option.name));
        this._planning.set(false);
      },
    });
  }

  /** Typed job titles: only the list of boards is needed. No CV, no AI. */
  useTitles(onDone?: () => void): void {
    if (this._mode() !== 'TITLES' || !this.canUseTitles()) return;
    if (this._plan()) {
      onDone?.();
      return;
    }
    this._planning.set(true);
    this._error.set(null);
    this.planSub?.unsubscribe();
    this.planSub = this.api.boards().subscribe({
      next: (boards) => {
        this._plan.set({ profile: null, searchTerms: [], boards });
        this.offer(boards);
        this._planning.set(false);
        onDone?.();
      },
      error: (err: ApiError) => {
        this._error.set(err);
        this._planning.set(false);
      },
    });
  }

  private offer(boards: readonly BoardInfo[]): void {
    this._choices.set(
      boards.map((b) => ({
        board: b.board,
        selected: false,
        types: [b.supportsAds ? 'AD' : 'POST'] as ItemType[],
        mode: 'INCOGNITO',
        accountConsent: false,
        minutes: 5,
      })),
    );
  }

  /** Opens every chosen board side by side. Boards never wait for, or stop, each other (FR-016). */
  start(): void {
    const plan = this._plan();
    if (!plan || this.startProblem() || this.running()) return;
    const run = ++this.runId;
    this._entries.set([]);
    this._judged.set(plan.profile !== null);
    const planned = this.selectedChoices().flatMap((c) =>
      c.types.map((itemType) => ({
        choice: c,
        session: {
          id: `s${Date.now().toString(36)}-${run}-${c.board}-${itemType}`,
          board: c.board,
          itemType,
          automatic: plan.boards.find((b) => b.board === c.board)?.automatic ?? false,
          status: 'OPENING',
          message: 'Opening the window…',
          deadline: null,
          count: 0,
          older: 0,
          unrelated: 0,
          abroad: 0,
        } satisfies JobSession as JobSession,
      })),
    );
    this._sessions.set(planned.map((p) => p.session));
    // One approval covers this search only.
    this._choices.update((list) => list.map((c) => ({ ...c, accountConsent: false })));
    this.startTimers();
    void Promise.all(planned.map((p) => this.runSession(run, plan, p.session, p.choice))).then(() => {
      if (run === this.runId) this.stopTimers();
    });
  }

  /** Continues a paused board after the user dealt with the login or check. */
  resume(id: string): void {
    this.resumers.get(id)?.();
  }

  stop(id: string): void {
    void this.bridge.send({ type: 'STOP', sessionId: id });
    this.patch(id, (s) => (s.status === 'FAILED' ? {} : { status: 'DONE', message: 'Stopped. The jobs found so far are kept.' }));
    this.resumers.get(id)?.();
  }

  stopAll(): void {
    for (const s of this._sessions()) if (s.status !== 'DONE' && s.status !== 'FAILED') this.stop(s.id);
  }

  /** Clears everything (CV, plan, results) — nothing is kept. */
  reset(): void {
    this.stopAll();
    this.runId++;
    this.stopTimers();
    this.planSub?.unsubscribe();
    this._planning.set(false);
    this._cvFile.set(null);
    this._consent.set(false);
    this._trainingConsent.set(false);
    this._error.set(null);
    this._plan.set(null);
    this._terms.set([]);
    this._location.set('');
    this._days.set(MAX_DAYS);
    this._choices.set([]);
    this._sessions.set([]);
    this._entries.set([]);
  }

  private async runSession(run: number, plan: SearchPlan, session: JobSession, choice: BoardChoice): Promise<void> {
    const { id, board, itemType, automatic } = session;
    this.leftOut.set(id, new Set());
    const terms = [...this._terms()];
    const location = this._location().trim();
    const days = this._days();
    const { profile } = plan;
    const option = this.selectedOption();
    const training = this._trainingConsent();
    const used = [0];
    const opened = new Set<string>();
    let steps = 0;
    let pages = 1;
    let dry = 0;
    let checks = 0;
    let next: AgentStep | null = null;
    const active = () => run === this.runId && this.session(id)?.status !== 'DONE' && this.session(id)?.status !== 'FAILED';

    const ask = (items: FoundItem[], atEnd: boolean, hasNextPage: boolean) =>
      firstValueFrom(
        this.api.step({
          consent: true,
          option: option!.id,
          trainingConsent: training,
          board,
          profile: profile!,
          searchTerms: terms,
          location: location || null,
          items: items.map(({ url: _url, full: _full, author: _author, group: _group, ...item }) => item),
          session: {
            steps: Math.min(steps, MAX_STEPS),
            pages: Math.min(pages, MAX_PAGES),
            usedTermIndexes: used,
            atEnd,
            hasNextPage,
            fitCount: this._entries().filter((e) => e.board === board && e.label === 'STRONG_FIT').length,
          },
        }),
      );

    let reply = await this.bridge.send({
      type: 'OPEN', sessionId: id, board, itemType, mode: choice.mode, minutes: choice.minutes, automatic, terms, location, days,
    });
    if (!active()) {
      void this.bridge.send({ type: 'STOP', sessionId: id });
      return;
    }
    if (reply?.type !== 'OPENED') {
      this.fail(id, reply);
      return;
    }
    const { deadline } = reply;
    // Then the extension decides which page comes next.
    const guided = reply.guided === true;
    const work = guided ? 'Looking in searches, your groups, public job groups and your home page.' : automatic ? 'Searching and reading…' : `Scroll down in the ${BOARD_NAMES[board]} window. New results are added here as they appear.`;
    this.patch(id, () => ({ status: 'RUNNING', message: work, deadline }));

    let judged = { read: 0, good: 0, old: 0 };
    while (active()) {
      reply = await this.bridge.send(next ? { type: 'STEP', sessionId: id, step: next, ...(guided && { result: judged }) } : { type: 'COLLECT', sessionId: id });
      if (run !== this.runId) return;
      if (!reply || reply.type === 'ERROR') return this.fail(id, reply);
      if (reply.type === 'CLOSED') return this.finish(id, CLOSE_TEXT[reply.reason] ?? 'Finished.');
      if (reply.type === 'PAUSED') {
        if ((reply.reason === 'CAPTCHA' || reply.reason === 'BLOCKED') && ++checks > MAX_CHECKS) {
          void this.bridge.send({ type: 'STOP', sessionId: id });
          this.patch(id, () => ({ status: 'DONE', message: CHECK_REPEATS }));
          return;
        }
        const message = PAUSE_TEXT[reply.reason] ?? 'This board is waiting for you.';
        this.patch(id, () => ({ status: 'PAUSED', message }));
        await new Promise<void>((resolve) => this.resumers.set(id, resolve));
        this.resumers.delete(id);
        if (!active()) return;
        this.patch(id, () => ({ status: 'RUNNING', message: work }));
        next = null;
        continue;
      }
      if (reply.type !== 'ITEMS') return this.fail(id, null);
      checks = 0;
      const { atEnd, hasNextPage } = reply;
      // Shown at once; judged right after. Jobs already found stay even if this board stops now.
      const had = new Set(this._entries().map((e) => e.id));
      const items = this.addItems(id, board, reply.items, days, terms, location);
      dry = items.length ? 0 : dry + 1;
      if (!active()) return;
      // Tells the extension which pages are worth more time. A post that hides its place proves nothing.
      const sure = new Set(this._entries().filter((e) => e.board === board && !e.placeUnknown && e.match !== 'TEXT').map((e) => e.id));
      judged = {
        read: reply.items.length,
        good: items.filter((i) => !had.has(i.id) && sure.has(i.id)).length,
        old: reply.items.filter((i) => isTooOld(i.date, days)).length,
      };
      const seenAt = reply.from ? reply.items.length ? ` Now: ${reply.from}, ${judged.good} good of ${judged.read} posts.` : ` Now: ${reply.from}.` : '';
      const message = !automatic && reply.note ? NOTE_TEXT[reply.note] : work + seenAt;
      this.patch(id, () => ({ message }));
      if (!automatic && (!profile || items.length === 0)) {
        await this.delay(ASSISTED_READ_MS);
        continue;
      }
      try {
        let step: AgentStep;
        if (guided) {
          if (profile && items.length) {
            try {
              // A post that came again with its date or link was judged already.
              const fresh = items.filter((i) => this._entries().some((e) => e.board === board && e.id === i.id && e.label === 'NOT_CHECKED'));
              for (let i = 0; i < fresh.length; i += AI_BATCH) {
                const result = await ask(fresh.slice(i, i + AI_BATCH), atEnd, hasNextPage);
                if (run !== this.runId) return;
                this.judge(board, result.judgements);
              }
            } catch (err) {
              if ((err as ApiError).code !== 'AI_INVALID_OUTPUT') throw err;
            }
          }
          if (profile) {
            const fits = new Set(this._entries().filter((e) => e.board === board && (e.label === 'STRONG_FIT' || e.label === 'MAYBE')).map((e) => e.id));
            judged.good = items.filter((i) => !had.has(i.id) && fits.has(i.id)).length;
          }
          step = { type: atEnd || steps >= MAX_GUIDED_STEPS ? 'STOP' : 'SCROLL' };
        } else if (!profile) {
          step = nextStep({ steps, pages, used, terms: terms.length, atEnd: atEnd || (itemType === 'POST' && dry >= DRY_READS), hasNextPage });
        } else try {
          const result = await ask(items, atEnd, hasNextPage);
          if (run !== this.runId) return;
          this.judge(board, result.judgements);
          step = result.nextStep;
        } catch (err) {
          // One bad answer: leave the batch unchecked and go on with the default step.
          if ((err as ApiError).code !== 'AI_INVALID_OUTPUT') throw err;
          step = (await ask([], atEnd, hasNextPage)).nextStep;
        }
        if (step.type === 'OPEN_JOB' && step.itemId && opened.has(step.itemId)) {
          step = (await ask([], atEnd, hasNextPage)).nextStep;
        }
        if (!automatic) continue;
        steps++;
        if (step.type === 'OPEN_JOB' && step.itemId) opened.add(step.itemId);
        if (step.type === 'NEXT_PAGE') pages++;
        if (step.type === 'NEXT_PAGE' || step.type === 'SEARCH') dry = 0;
        if (step.type === 'SEARCH' && step.termIndex != null) used.push(step.termIndex);
        if (step.type === 'STOP') {
          void this.bridge.send({ type: 'STOP', sessionId: id });
          return this.finish(id, 'All searches are done.');
        }
        next = step;
      } catch (err) {
        if (run !== this.runId) return;
        void this.bridge.send({ type: 'STOP', sessionId: id });
        const e = withOptionName(err as ApiError, option!.id, () => option!.name);
        this.patch(id, () => ({ status: 'FAILED', message: `${e.message} ${e.nextStep}` }));
        return;
      }
    }
  }

  /** Ids left out so far, per session. */
  private readonly leftOut = new Map<string, Set<string>>();

  private session(id: string): JobSession | undefined {
    return this._sessions().find((s) => s.id === id);
  }

  private patch(id: string, change: (s: JobSession) => Partial<JobSession>): void {
    this._sessions.update((list) => list.map((s) => (s.id === id ? { ...s, ...change(s) } : s)));
  }

  private finish(id: string, message: string): void {
    this.patch(id, (s) => (s.status === 'DONE' ? {} : { status: 'DONE', message: s.count ? message : `${message} ${s.abroad ? ONLY_ABROAD : s.unrelated ? ONLY_UNRELATED : s.older ? ONLY_OLDER : NOTHING_FOUND}` }));
  }

  private fail(id: string, reply: ExtensionReply | null): void {
    void this.bridge.send({ type: 'STOP', sessionId: id });
    const text = reply?.type === 'ERROR' ? ERROR_TEXT[reply.reason] : undefined;
    this.patch(id, () => ({ status: 'FAILED', message: text ?? 'The extension stopped answering. Reload CVFit and try again.' }));
  }

  /** Adds new jobs and returns the ones inside the date range; only those are judged. */
  private addItems(id: string, board: JobEntry['board'], items: readonly FoundItem[], days: number, terms: readonly string[], location: string): FoundItem[] {
    // A post can come again when its date loads late; one that was left out is not counted twice.
    const out = this.leftOut.get(id) ?? new Set<string>();
    const web = items.filter((i) => i.url.startsWith('https://') && !out.has(i.id));
    const recent = web.filter((i) => !isTooOld(i.date, days));
    const old = new Set(web.filter((i) => !recent.includes(i)).map((i) => i.id));
    // Without an AI, simple rules keep only the posts that offer a typed job title.
    const matches = new Map(recent.map((i) => [i, this._judged() || i.type === 'AD' ? undefined : matchTitle(i.text, terms)]));
    const related = recent.filter((i) => matches.get(i) !== null);
    // Boards search ads by place themselves; post searches bring the whole world.
    const places = new Map(related.map((i) => [i, i.type === 'AD' ? 'HERE' : matchPlace(i, location)]));
    const valid = related.filter((i) => places.get(i) !== 'ELSEWHERE');
    for (const i of web) if (!valid.includes(i)) out.add(i.id);
    if (valid.length < recent.length) {
      this.patch(id, (s) => ({ unrelated: s.unrelated + recent.length - related.length, abroad: s.abroad + related.length - valid.length }));
    }
    if (old.size) {
      // A job's own page can show a date its search result didn't have.
      const before = this._entries().length;
      this._entries.update((list) => list.filter((e) => e.board !== board || !old.has(e.id)));
      const removed = before - this._entries().length;
      this.patch(id, (s) => ({ older: s.older + old.size, count: s.count - removed }));
    }
    if (valid.length === 0) return valid;
    this._entries.update((list) => {
      const out = [...list];
      for (const item of valid) {
        const at = out.findIndex((e) => e.board === board && e.id === item.id);
        const old = out[at];
        const match = matches.get(item);
        const details = { place: item.place ?? old?.place ?? null, company: item.company ?? old?.company ?? null, date: item.date ?? old?.date ?? null };
        const entry: JobEntry = {
          ...item, ...details, board,
          // Never swap a post's own link for a search.
          url: old && isPostSearch(item.url) ? old.url : item.url,
          ...(match && { match: match.where, title: match.line && match.line.length <= 120 ? match.line.replace(/^[^\p{L}\p{N}.[(]+/u, '') : item.title }),
          ...(places.get(item) === 'UNKNOWN' && { placeUnknown: true }),
          label: old?.label ?? 'NOT_CHECKED',
          reason: old?.reason ?? (this._judged() ? 'Not checked yet.' : ''),
          quote: old?.quote ?? null,
        };
        if (old) out[at] = entry;
        else out.push(entry);
      }
      this.patch(id, (s) => ({ count: s.count + (out.length - list.length) }));
      return out;
    });
    return valid;
  }

  private judge(board: JobEntry['board'], judgements: readonly Judgement[]): void {
    const byId = new Map(judgements.map((j) => [j.itemId, j]));
    this._entries.update((list) =>
      list.map((e) => {
        const j = e.board === board ? byId.get(e.id) : undefined;
        return j ? { ...e, label: j.label, reason: j.reason, quote: j.quoteVerified ? j.quote : null } : e;
      }),
    );
  }

  private startTimers(): void {
    this.stopTimers();
    this._now.set(Date.now());
    this.timers = [
      setInterval(() => this._now.set(Date.now()), 1000),
      setInterval(() => void this.heartbeat(), HEARTBEAT_MS),
    ];
  }

  private stopTimers(): void {
    this.timers.forEach(clearInterval);
    this.timers = [];
  }

  /** Tells the extension CVFit is still open, and ends boards whose window is gone. */
  private async heartbeat(): Promise<void> {
    const run = this.runId;
    const reply = await this.bridge.send({ type: 'HEARTBEAT' });
    if (run !== this.runId || reply?.type !== 'ALIVE') return;
    for (const s of this._sessions()) {
      if ((s.status === 'RUNNING' || s.status === 'PAUSED') && !reply.open.includes(s.id)) {
        const timeUp = s.deadline !== null && Date.now() >= s.deadline;
        this.finish(s.id, timeUp ? CLOSE_TEXT['TIME_UP'] : CLOSE_TEXT['WINDOW_CLOSED']);
        this.resumers.get(s.id)?.();
      }
    }
  }
}
