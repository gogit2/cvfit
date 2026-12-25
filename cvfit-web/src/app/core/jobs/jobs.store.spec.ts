import { ApiKeyStore } from '../api-key.store';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { makeFile, makeOptions } from '../../testing/fixtures';
import { PLAN, foundItem, judged } from '../../testing/jobs-fixtures';
import { ApiService } from '../api.service';
import { toApiError } from '../error-messages';
import { ExtensionBridge } from './extension-bridge.service';
import { JobsApiService } from './jobs-api.service';
import { Board, ExtensionReply, ExtensionRequest, JobStepRequest } from './jobs.models';
import { JOBS_DELAY, JobsStore } from './jobs.store';

const items = (...ids: string[]): ExtensionReply => ({ type: 'ITEMS', items: ids.map((i) => foundItem(i)), atEnd: false, hasNextPage: true });

describe('JobsStore', () => {
  let store: JobsStore;
  let sent: ExtensionRequest[];
  let access: ExtensionReply;
  let pong: ExtensionReply | null;
  /** Replies per board to COLLECT/STEP, in order; then time is up. */
  let script: Partial<Record<Board, ExtensionReply[]>>;
  let step: jest.Mock;
  const boards = new Map<string, Board>();

  const settle = async () => {
    for (let i = 0; i < 80; i++) await Promise.resolve();
  };
  const session = (b: Board) => store.sessions().find((s) => s.board === b)!;

  beforeEach(async () => {
    sent = [];
    script = {};
    boards.clear();
    pong = { type: 'PONG', version: '1', privateAllowed: true };
    access = { type: 'ACCESS', allowed: ['WUZZUF', 'INDEED', 'LINKEDIN'] };
    step = jest.fn((r: JobStepRequest) => of(judged(r, { type: 'SCROLL' })));
    const send = async (r: ExtensionRequest): Promise<ExtensionReply | null> => {
      sent.push(r);
      if (r.type === 'PING') return pong;
      if (r.type === 'CHECK_ACCESS') return access;
      if (r.type === 'OPEN') {
        boards.set(r.sessionId, r.board);
        return { type: 'OPENED', deadline: Date.now() + 60_000 };
      }
      if (r.type === 'COLLECT' || r.type === 'STEP') {
        return script[boards.get(r.sessionId)!]?.shift() ?? { type: 'CLOSED', reason: 'TIME_UP' };
      }
      return { type: 'CLOSED', reason: 'STOPPED' };
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: ApiService, useValue: { getOptions: () => of(makeOptions()) } },
        { provide: JobsApiService, useValue: { plan: jest.fn(() => of(PLAN)), boards: () => of(PLAN.boards), step } },
        { provide: ExtensionBridge, useValue: { send } },
        { provide: JOBS_DELAY, useValue: () => Promise.resolve() },
      ],
    });
    store = TestBed.inject(JobsStore);
    store.loadOptions();
    store.setCvFile(makeFile('cv.pdf'));
    store.setConsent(true);
    store.requestPlan();
    await store.checkExtension();
    sent = [];
  });
  afterEach(() => store.reset());

  it('needs the user key for a CV search, before planning and before starting', () => {
    TestBed.inject(ApiService).getOptions = () => of(makeOptions().map((o) => ({ ...o, requiresApiKey: o.id === 'CLAUDE' })));
    store.loadOptions();
    store.updateChoice('WUZZUF', { selected: true });
    expect(store.canPlan()).toBe(false);
    expect(store.startProblem()).toContain('Claude API key');
    TestBed.inject(ApiKeyStore).set('CLAUDE', 'sk-ant-test-123');
    expect(store.canPlan()).toBe(true);
    expect(store.startProblem()).toBeNull();
  });

  it('offers only hosted options and resets consent when the AI changes', () => {
    expect(store.options().map((o) => o.id)).toEqual(['CLAUDE', 'GEMINI']);
    store.selectOption('GEMINI');
    expect(store.consent()).toBe(false);
  });

  it('leaves out older jobs before the AI sees them, and keeps jobs without a date', async () => {
    const dated = (id: string, date: string | null) => foundItem(id, { date });
    script.WUZZUF = [
      { type: 'ITEMS', items: [dated('new', '2 days ago'), dated('old', '2 weeks ago'), dated('none', null)], atEnd: false, hasNextPage: true },
      // The job's own page shows that it is old after all.
      { type: 'ITEMS', items: [dated('none', '2020-01-01')], atEnd: false, hasNextPage: true },
    ];
    store.setDays(7);
    store.setDays(5); // not offered
    store.updateChoice('WUZZUF', { selected: true });
    store.start();
    await settle();
    expect(sent.find((r) => r.type === 'OPEN')).toMatchObject({ days: 7 });
    expect(step.mock.calls[0][0].items.map((i: { id: string }) => i.id)).toEqual(['new', 'none']);
    expect(store.entries().map((e) => e.id)).toEqual(['new']);
    expect(session('WUZZUF')).toMatchObject({ count: 1, older: 2 });
  });

  it('says when a board had only older jobs', async () => {
    script.WUZZUF = [{ type: 'ITEMS', items: [foundItem('old', { date: '30+ days ago' })], atEnd: true, hasNextPage: false }];
    store.setDays(30);
    store.updateChoice('WUZZUF', { selected: true });
    store.start();
    await settle();
    expect(store.entries()).toEqual([]);
    expect(session('WUZZUF').message).toContain('older than you asked for');
  });

  it('searches typed titles without a CV, AI or judging', async () => {
    const page = (id: string, atEnd: boolean, hasNextPage: boolean): ExtensionReply => ({ type: 'ITEMS', items: [foundItem(id)], atEnd, hasNextPage });
    script.WUZZUF = [page('a', false, true), page('b', true, true), page('c', true, false), page('d', true, false)];
    store.setMode('TITLES');
    store.setConsent(false);
    store.setCvFile(null);
    expect(store.canUseTitles()).toBe(false);
    store.addTerm('Java developer');
    store.addTerm('Backend engineer');
    const done = jest.fn();
    store.useTitles(done);
    expect(done).toHaveBeenCalled();
    store.updateChoice('WUZZUF', { selected: true });
    expect(store.startProblem()).toBeNull();
    store.start();
    await settle();
    expect(sent.filter((r) => r.type === 'STEP').map((r) => (r as { step: unknown }).step)).toEqual([
      { type: 'SCROLL' }, { type: 'NEXT_PAGE' }, { type: 'SEARCH', termIndex: 1 },
    ]);
    expect(step).not.toHaveBeenCalled();
    expect(store.judged()).toBe(false);
    expect(store.entries()).toHaveLength(4);
    expect(store.entries().every((e) => e.label === 'NOT_CHECKED' && e.reason === '')).toBe(true);
    expect(session('WUZZUF').message).toBe('All searches are done.');
  });

  it('only reads in assisted mode when titles are typed', async () => {
    script.LINKEDIN = [items('a'), items('b')];
    store.setMode('TITLES');
    store.addTerm('Java developer');
    store.useTitles();
    store.updateChoice('LINKEDIN', { selected: true });
    store.start();
    await settle();
    expect(store.entries()).toHaveLength(2);
    expect(sent.some((r) => r.type === 'STEP')).toBe(false);
    expect(step).not.toHaveBeenCalled();
  });

  it('starts over when the way to search changes, and needs consent again after an AI change', () => {
    store.setLocation('Cairo');
    store.selectOption('GEMINI');
    store.updateChoice('WUZZUF', { selected: true });
    expect(store.startProblem()).toContain('Agree to how your CV is used');
    store.setMode('TITLES');
    expect([store.plan(), store.terms(), store.choices()]).toEqual([null, [], []]);
    expect(store.location()).toBe('Cairo');
  });

  it('starts with private windows, 5 minutes, and no account consent', () => {
    expect(store.choices().every((c) => c.mode === 'INCOGNITO' && c.minutes === 5 && !c.accountConsent && !c.selected)).toBe(true);
    expect(store.terms()).toEqual(PLAN.searchTerms);
  });

  it('says what blocks the start', async () => {
    expect(store.startProblem()).toMatch(/job board/);
    store.updateChoice('WUZZUF', { selected: true, minutes: 31 });
    expect(store.startProblem()).toMatch(/1 to 30/);
    store.updateChoice('WUZZUF', { minutes: NaN });
    expect(store.startProblem()).toMatch(/1 to 30/);
    store.updateChoice('WUZZUF', { minutes: 5, mode: 'OWN_ACCOUNT' });
    expect(store.startProblem()).toMatch(/account warning/);
    store.updateChoice('WUZZUF', { accountConsent: true });
    expect(store.startProblem()).toBeNull();
    access = { type: 'ACCESS', allowed: [] };
    await store.checkExtension();
    expect(store.startProblem()).toMatch(/Wuzzuf/);
    pong = null;
    await store.checkExtension();
    expect(store.startProblem()).toMatch(/Install/);
    store.start();
    expect(sent.some((r) => r.type === 'OPEN')).toBe(false);
  });

  it('collects, judges and follows the next step, without sending links to the backend', async () => {
    script.WUZZUF = [items('a', 'b'), items('c')];
    step.mockImplementationOnce((r: JobStepRequest) => of(judged(r, { type: 'SEARCH', termIndex: 1 })));
    store.updateChoice('WUZZUF', { selected: true });
    store.start();
    await settle();
    expect(sent.filter((r) => r.type === 'STEP').map((r) => (r as { step: unknown }).step)).toEqual([
      { type: 'SEARCH', termIndex: 1 },
      { type: 'SCROLL' },
    ]);
    expect(store.entries().map((e) => [e.id, e.label])).toEqual([['a', 'STRONG_FIT'], ['b', 'STRONG_FIT'], ['c', 'STRONG_FIT']]);
    expect(session('WUZZUF')).toMatchObject({ status: 'DONE', count: 3, message: 'Time is up.' });
    expect(JSON.stringify(step.mock.calls)).not.toContain('https://');
    expect(step.mock.calls[1][0].session).toMatchObject({ steps: 1, usedTermIndexes: [0, 1], fitCount: 2 });
  });

  it('keeps other boards going when one fails, and keeps its jobs', async () => {
    script.WUZZUF = [items('a')];
    script.INDEED = [items('b'), items('c')];
    step.mockImplementation((r: JobStepRequest) =>
      r.board === 'WUZZUF' ? throwError(() => toApiError('AI_UNAVAILABLE')) : of(judged(r, { type: 'SCROLL' })),
    );
    store.updateChoice('WUZZUF', { selected: true });
    store.updateChoice('INDEED', { selected: true });
    store.start();
    await settle();
    expect(session('WUZZUF').status).toBe('FAILED');
    expect(session('INDEED')).toMatchObject({ status: 'DONE', count: 2 });
    expect(store.entries().find((e) => e.id === 'a')?.label).toBe('NOT_CHECKED');
  });

  it('leaves a batch unchecked after one bad AI answer and goes on', async () => {
    script.WUZZUF = [items('a'), items('b')];
    step.mockImplementationOnce(() => throwError(() => toApiError('AI_INVALID_OUTPUT')));
    store.updateChoice('WUZZUF', { selected: true });
    store.start();
    await settle();
    expect(store.entries().map((e) => e.label)).toEqual(['NOT_CHECKED', 'STRONG_FIT']);
    expect(session('WUZZUF').status).toBe('DONE');
  });

  it('pauses for a login and continues only when asked', async () => {
    script.WUZZUF = [{ type: 'PAUSED', reason: 'LOGIN' }, items('a')];
    store.updateChoice('WUZZUF', { selected: true });
    store.start();
    await settle();
    expect(session('WUZZUF').status).toBe('PAUSED');
    expect(session('WUZZUF').message).toMatch(/log in/);
    expect(store.running()).toBe(true);
    store.resume(session('WUZZUF').id);
    await settle();
    expect(session('WUZZUF')).toMatchObject({ status: 'DONE', count: 1 });
  });

  it('never sends a page action in assisted mode', async () => {
    script.LINKEDIN = [items(), items('a'), items('b')];
    store.updateChoice('LINKEDIN', { selected: true });
    store.start();
    await settle();
    expect(sent.some((r) => r.type === 'STEP')).toBe(false);
    expect(step).toHaveBeenCalledTimes(2);
    expect(store.entries()).toHaveLength(2);
  });

  it('stops one board, keeps its jobs, and asks for account consent again next time', async () => {
    script.WUZZUF = [items('a'), { type: 'PAUSED', reason: 'CAPTCHA' }];
    store.updateChoice('WUZZUF', { selected: true, mode: 'OWN_ACCOUNT' });
    store.updateChoice('WUZZUF', { accountConsent: true });
    store.start();
    await settle();
    store.stop(session('WUZZUF').id);
    await settle();
    expect(session('WUZZUF').status).toBe('DONE');
    expect(store.entries()).toHaveLength(1);
    expect(sent.at(-1)?.type).toBe('STOP');
    expect(store.choices().find((c) => c.board === 'WUZZUF')?.accountConsent).toBe(false);
  });

  it('explains an empty board and a missing permission', async () => {
    script.WUZZUF = [items()];
    script.INDEED = [{ type: 'ERROR', reason: 'PAGE_UNREADABLE' }];
    store.updateChoice('WUZZUF', { selected: true });
    store.updateChoice('INDEED', { selected: true });
    store.start();
    await settle();
    expect(session('WUZZUF').message).toMatch(/No jobs could be read/);
    expect(session('INDEED')).toMatchObject({ status: 'FAILED', message: "CVFit couldn't read this board's page." });
  });

  it('forgets everything on reset', () => {
    store.reset();
    expect([store.cvFile(), store.plan(), store.entries().length, store.sessions().length, store.consent()]).toEqual([null, null, 0, 0, false]);
  });
});
