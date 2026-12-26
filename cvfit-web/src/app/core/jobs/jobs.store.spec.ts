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
  let guided: boolean;
  const boards = new Map<string, Board>();

  const settle = async () => {
    for (let i = 0; i < 80; i++) await Promise.resolve();
  };
  const session = (b: Board) => store.sessions().find((s) => s.board === b)!;

  beforeEach(async () => {
    sent = [];
    script = {};
    guided = false;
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
        return { type: 'OPENED', deadline: Date.now() + 60_000, guided };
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
    expect(store.options().map((o) => o.id)).toEqual(['CLAUDE', 'GEMINI', 'GROQ']);
    store.selectOption('GEMINI');
    expect(store.consent()).toBe(false);
  });

  it('does not send the name of who posted to the AI step', async () => {
    script.WUZZUF = [{ type: 'ITEMS', items: [foundItem('p', { type: 'POST', author: 'Sara Ali' })], atEnd: true, hasNextPage: false }];
    store.updateChoice('WUZZUF', { selected: true });
    store.start();
    await settle();
    expect(step).toHaveBeenCalled();
    expect(JSON.stringify(step.mock.calls)).not.toContain('Sara Ali');
    expect(store.entries()[0].author).toBe('Sara Ali');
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

  it('keeps only posts that offer the typed title, and moves on when none do', async () => {
    const post = (id: string, text: string) => foundItem(id, { type: 'POST', title: 'WE ARE HIRING!', text });
    const read = (...found: ReturnType<typeof post>[]): ExtensionReply => ({ type: 'ITEMS', items: found, atEnd: false, hasNextPage: true });
    script.WUZZUF = [
      read(post('m', 'We need a software engineer\nSkills: Java'), post('a', 'WE ARE HIRING!\n- Java Developer (Cairo)'), post('b', 'Hiring | AI Engineer')),
      read(post('c', 'Hiring a nurse')), read(), read(post('d', 'Hiring a chef')), read(),
    ];
    store.setMode('TITLES');
    store.addTerm('Senior Java developer');
    store.useTitles();
    store.updateChoice('WUZZUF', { selected: true, types: ['POST'] });
    store.start();
    await settle();
    expect(store.entries().map((e) => [e.id, e.match, e.title])).toEqual([
      ['m', 'TEXT', 'WE ARE HIRING!'], ['a', 'TITLE', 'Java Developer (Cairo)'],
    ]);
    expect(session('WUZZUF')).toMatchObject({ count: 2, unrelated: 3 });
    expect(sent.filter((r) => r.type === 'STEP').map((r) => (r as { step: { type: string } }).step.type)).toEqual(['SCROLL', 'SCROLL', 'SCROLL', 'NEXT_PAGE', 'SCROLL']);
  });

  it('leaves out posts from other countries and marks the ones that do not say', async () => {
    const post = (id: string, text: string) => foundItem(id, { type: 'POST', place: null, text });
    script.WUZZUF = [{ type: 'ITEMS', atEnd: true, hasNextPage: false, items: [
      post('x', 'Hiring a Java developer'), post('in', 'Hiring a Java developer in Pune, India'), post('eg', 'Hiring a Java developer in Cairo'),
    ] }];
    store.setMode('TITLES');
    store.addTerm('Java developer');
    store.setLocation('Egypt');
    store.useTitles();
    store.updateChoice('WUZZUF', { selected: true, types: ['POST'] });
    store.start();
    await settle();
    expect(store.entries().map((e) => [e.id, e.placeUnknown])).toEqual([['x', true], ['eg', undefined]]);
    expect(session('WUZZUF')).toMatchObject({ count: 2, abroad: 1, unrelated: 0 });
  });

  it('uses a date that loads late, and counts a left-out post once', async () => {
    guided = true;
    const post = (id: string, text: string, date: string | null) => foundItem(id, { type: 'POST', text, date });
    const read = (...found: ReturnType<typeof post>[]): ExtensionReply => ({ type: 'ITEMS', items: found, atEnd: false, hasNextPage: true });
    const java = 'Hiring a Java developer in Cairo';
    script.WUZZUF = [read(post('a', java, null), post('b', java, null), post('n', 'Hiring a nurse', null)), read(post('a', java, '2 years ago'), post('b', java, '3d'), post('n', 'Hiring a nurse', '3d'))];
    store.setMode('TITLES');
    store.addTerm('Java developer');
    store.setDays(7);
    store.useTitles();
    store.updateChoice('WUZZUF', { selected: true, types: ['POST'] });
    store.start();
    await settle();
    expect(store.entries().map((e) => [e.id, e.date])).toEqual([['b', '3d']]);
    expect(session('WUZZUF')).toMatchObject({ count: 1, older: 1, unrelated: 1 });
  });

  it('replaces a search by the link of the post, never the other way', async () => {
    guided = true;
    const find = 'https://www.facebook.com/search/posts/?q=x';
    const own = 'https://www.facebook.com/groups/9/posts/55/';
    const read = (url: string): ExtensionReply => ({ type: 'ITEMS', items: [foundItem('p', { url })], atEnd: false, hasNextPage: true });
    script.WUZZUF = [read(find), read(own), read(find)];
    store.updateChoice('WUZZUF', { selected: true });
    store.start();
    await settle();
    expect(store.entries().map((e) => e.url)).toEqual([own]);
    expect(step).toHaveBeenCalledTimes(1);
  });

  it('tells the extension how good each page was', async () => {
    guided = true;
    const post = (id: string, text: string, over = {}) => foundItem(id, { type: 'POST', place: null, text, ...over });
    const java = 'Hiring a Java developer';
    script.WUZZUF = [
      { type: 'ITEMS', atEnd: false, hasNextPage: true, from: 'Java Jobs Egypt', items: [
        post('a', java, { group: 'Java Jobs Egypt' }), post('b', java), post('c', java, { date: '2 years ago' }), post('d', 'Hiring a nurse in Cairo'), post('e', `${java} in Pune`),
      ] },
      { type: 'ITEMS', atEnd: true, hasNextPage: false, items: [] },
    ];
    store.setMode('TITLES');
    store.addTerm('Java developer');
    store.setLocation('Egypt');
    store.setDays(7);
    store.useTitles();
    store.updateChoice('WUZZUF', { selected: true, types: ['POST'] });
    store.start();
    await settle();
    expect(sent.find((r) => r.type === 'STEP')).toMatchObject({ result: { read: 5, good: 1, old: 1 } });
    expect(store.entries().map((e) => [e.id, e.placeUnknown])).toEqual([['a', undefined], ['b', true]]);
  });

  it('lets the extension choose the pages in a guided search', async () => {
    guided = true;
    const read = (id: string | null, atEnd = false): ExtensionReply => ({ type: 'ITEMS', items: id ? [foundItem(id)] : [], atEnd, hasNextPage: !atEnd });
    script.WUZZUF = [read('a'), read(null), read(null), read(null), read(null), read('b', true)];
    store.updateChoice('WUZZUF', { selected: true });
    store.start();
    await settle();
    await settle();
    expect(sent.filter((r) => r.type === 'STEP').map((r) => (r as { step: { type: string } }).step.type)).toEqual(Array(5).fill('SCROLL'));
    expect(step).toHaveBeenCalledTimes(2);
    expect(session('WUZZUF')).toMatchObject({ status: 'DONE', count: 2 });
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

  it('says when nothing can be read in a window the user controls', async () => {
    script.LINKEDIN = [{ type: 'ITEMS', items: [], atEnd: true, hasNextPage: false, note: 'OTHER_PAGE' }];
    store.updateChoice('LINKEDIN', { selected: true });
    const seen: string[] = [];
    Object.assign(store, { delay: async () => void seen.push(session('LINKEDIN').message) });
    store.start();
    await settle();
    expect(seen[0]).toContain('not a search page');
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

  it('stops a board that keeps asking for a check, and keeps its jobs', async () => {
    const check: ExtensionReply = { type: 'PAUSED', reason: 'CAPTCHA' };
    script.WUZZUF = [items('a'), check, check, check, check];
    store.updateChoice('WUZZUF', { selected: true });
    store.start();
    await settle();
    for (let i = 0; i < 3; i++) {
      expect(session('WUZZUF').status).toBe('PAUSED');
      store.resume(session('WUZZUF').id);
      await settle();
    }
    expect(session('WUZZUF')).toMatchObject({ status: 'DONE', count: 1 });
    expect(session('WUZZUF').message).toContain('kept asking');
    expect(sent.at(-1)?.type).toBe('STOP');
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
