import { BOARDS, hasPage, onBoard } from '../boards/boards';
import { AgentStep, CloseReason, OpenRequest, ReaderCommand, ReaderReply, Reply, StepResult } from '../types';
import { LOOK_MS, Page, TURN_MS, Visit, addGroups, finished, learn, plan } from './pages';

export const MIN_GAP_MS = 3000;
export const HEARTBEAT_LIMIT_MS = 20_000;
const MAX_ITEMS = 200;
/** Guided sessions read many pages. */
const MAX_GUIDED_ITEMS = 600;
const LOAD_TIMEOUT_MS = 25_000;
/** Facebook keeps loading long after its posts can be read. */
const GUIDED_LOAD_MS = 8000;

/** Kept in memory-only browser storage because background scripts can be unloaded. Never holds job text. */
export interface Session extends OpenRequest {
  owner: number;
  windowId: number;
  tabId: number;
  deadline: number;
  lastSeen: number;
  lastAction: number;
  term: number;
  page: number;
  links: Record<string, string>;
  /** Only in guided sessions: the page being read, the pages in line, and the groups already in line or read. */
  visit?: Visit;
  waiting?: Page[];
  groups?: string[];
  first?: string;
}

/** The browser features sessions need; faked in tests. */
export interface Browser {
  now(): number;
  sleep(ms: number): Promise<void>;
  load(): Promise<Record<string, Session>>;
  save(all: Record<string, Session>): Promise<void>;
  privateAllowed(): Promise<boolean>;
  siteAllowed(host: string): Promise<boolean>;
  openWindow(url: string, incognito: boolean): Promise<{ windowId: number; tabId: number }>;
  closeWindow(windowId: number): Promise<void>;
  windowExists(windowId: number): Promise<boolean>;
  go(tabId: number, url: string): Promise<void>;
  openTab(windowId: number, url: string): Promise<number>;
  closeTab(tabId: number): Promise<void>;
  /** Address of a finished tab, or undefined when it is gone or on a site we may not see. */
  loadedUrl(tabId: number, timeoutMs: number): Promise<string | undefined>;
  read(tabId: number, command: ReaderCommand): Promise<ReaderReply | null>;
}

/** Runs board windows: only the fixed steps, only windows it opened, never past the deadline. */
export class Sessions {
  private readonly closed = new Map<string, CloseReason>();
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly b: Browser) {}

  async open(owner: number, r: OpenRequest): Promise<Reply> {
    if (r.mode === 'INCOGNITO' && !(await this.b.privateAllowed())) return { type: 'ERROR', reason: 'NO_PRIVATE_ACCESS' };
    if (!(await this.b.siteAllowed(BOARDS[r.board].host))) return { type: 'ERROR', reason: 'NO_SITE_ACCESS' };
    if ((await this.b.load())[r.sessionId]) return { type: 'ERROR', reason: 'BAD_REQUEST' };
    const feeds = r.automatic && r.itemType === 'POST' ? BOARDS[r.board].feeds : undefined;
    const pages = feeds ? plan({ ...r, feeds }, new Date(this.b.now())) : [];
    const url = pages[0]?.url ?? BOARDS[r.board].searchUrl({ term: r.terms[0], location: r.location, days: r.days, page: 0, itemType: r.itemType });
    const { windowId, tabId } = await this.b.openWindow(url, r.mode === 'INCOGNITO');
    const guided = pages.length > 0;
    const now = this.b.now();
    const deadline = now + r.minutes * 60_000;
    await this.update((all) => {
      all[r.sessionId] = { ...r, owner, windowId, tabId, deadline, lastSeen: now, lastAction: now, term: 0, page: 0, links: {},
        ...(guided && { visit: { page: pages[0], turns: 0, good: 0 }, waiting: pages.slice(1), groups: [], first: url }),
      };
    });
    return { type: 'OPENED', deadline, guided };
  }

  /** Reads what is on screen without doing anything to the page. */
  async collect(owner: number, id: string): Promise<Reply> {
    const s = await this.live(owner, id);
    if ('type' in s) return s;
    return s.visit ? this.turn(s, 'collect') : this.read(s, 'collect');
  }

  async step(owner: number, id: string, step: AgentStep, result?: StepResult): Promise<Reply> {
    if (step.type === 'STOP') return this.stop(owner, id);
    const s = await this.live(owner, id);
    if ('type' in s) return s;
    // Assisted boards: the user searches and scrolls, never the extension (FR-031).
    if (!s.automatic) return { type: 'ERROR', reason: 'BAD_REQUEST' };
    await this.b.sleep(Math.max(0, s.lastAction + MIN_GAP_MS - this.b.now()));
    const again = await this.live(owner, id);
    if ('type' in again) return again;
    await this.patch(id, { lastAction: this.b.now() });
    // In a guided session the extension picks the pages; every step is one more turn.
    if (again.visit) {
      await this.settle(again, result);
      const now = await this.live(owner, id);
      return 'type' in now ? now : this.turn(now, 'scroll');
    }
    switch (step.type) {
      case 'SCROLL':
        return this.read(again, 'scroll');
      case 'SEARCH':
        return step.termIndex < s.terms.length ? this.goTo(again, step.termIndex, 0) : { type: 'ERROR', reason: 'BAD_REQUEST' };
      case 'NEXT_PAGE':
        return hasPage(s.board, s.itemType, s.page + 1) ? this.goTo(again, s.term, s.page + 1) : { type: 'ERROR', reason: 'BAD_REQUEST' };
      case 'OPEN_JOB':
        return this.openJob(again, step.itemId);
    }
  }

  async stop(owner: number, id: string): Promise<Reply> {
    const s = (await this.b.load())[id];
    if (s && s.owner === owner) await this.close(id, 'STOPPED');
    return { type: 'CLOSED', reason: this.closed.get(id) ?? 'STOPPED' };
  }

  async heartbeat(owner: number): Promise<Reply> {
    await this.update((all) => {
      for (const s of Object.values(all)) if (s.owner === owner) s.lastSeen = this.b.now();
    });
    await this.sweep();
    const all = await this.b.load();
    return { type: 'ALIVE', open: Object.values(all).filter((s) => s.owner === owner).map((s) => s.sessionId) };
  }

  async pageGone(owner: number): Promise<void> {
    for (const s of Object.values(await this.b.load())) if (s.owner === owner) await this.close(s.sessionId, 'PAGE_GONE');
  }

  async windowClosed(windowId: number): Promise<void> {
    for (const s of Object.values(await this.b.load())) if (s.windowId === windowId) await this.forget(s.sessionId, 'WINDOW_CLOSED');
  }

  /** Closes windows past their time limit or whose CVFit page is gone. */
  async sweep(): Promise<void> {
    const now = this.b.now();
    for (const s of Object.values(await this.b.load())) {
      if (now >= s.deadline) await this.close(s.sessionId, 'TIME_UP');
      else if (now - s.lastSeen > HEARTBEAT_LIMIT_MS) await this.close(s.sessionId, 'PAGE_GONE');
    }
  }

  /** After CVFit judged the last posts: stay, or go to the next page in line. */
  private async settle(s: Session, result?: StepResult): Promise<void> {
    let visit = structuredClone(s.visit!);
    if (visit.turns === 0) return;
    const verdict = result ?? { read: 0, good: 0, old: 0 };
    visit.good += verdict.good;
    const waiting = learn(structuredClone(s.waiting!), visit, verdict, { ...s, feeds: BOARDS[s.board].feeds! });
    if (finished(visit, verdict)) {
      const page = waiting.shift();
      if (page) {
        await this.b.go(s.tabId, page.url);
        visit = { page, turns: 0, good: 0 };
      } else {
        visit.over = true;
      }
    }
    await this.patch(s.sessionId, { visit, waiting });
  }

  /** Reads the page: a short look when it is new, longer when it was worth staying. */
  private async turn(s: Session, cmd: 'collect' | 'scroll'): Promise<Reply> {
    const visit = structuredClone(s.visit!);
    if (visit.over) return { type: 'ITEMS', items: [], atEnd: true, hasNextPage: false };
    const { kind, group } = visit.page;
    const lists = kind === 'MY_GROUPS' || kind === 'FIND_GROUPS';
    const url = await this.b.loadedUrl(s.tabId, GUIDED_LOAD_MS);
    if (!(await this.b.load())[s.sessionId]) return this.closedReply(s.sessionId);
    if (!onBoard(s.board, url)) return { type: 'PAUSED', reason: 'LEFT_BOARD' };
    const seen = Object.keys(s.links);
    const reply = await this.b.read(
      s.tabId,
      lists
        ? { cmd: 'groups', board: s.board }
        : { cmd, board: s.board, itemType: s.itemType, seen, expand: true, ms: visit.turns === 0 ? LOOK_MS : TURN_MS },
    );
    if (!(await this.b.load())[s.sessionId]) return this.closedReply(s.sessionId);
    // One page that can't be read is no reason to stop, unless it is the first.
    if (!reply && seen.length === 0 && visit.page.url === s.first) return { type: 'ERROR', reason: 'PAGE_UNREADABLE' };
    if (reply && reply.state !== 'OK') return { type: 'PAUSED', reason: reply.state };

    const items = (reply?.items ?? [])
      .filter((i) => onBoard(s.board, i.url))
      .slice(0, Math.max(0, MAX_GUIDED_ITEMS - seen.length))
      .map((i) => (group ? { ...i, group: group.name } : i));
    const waiting = structuredClone(s.waiting!);
    const groups = [...s.groups!];
    if (lists) addGroups(waiting, groups, reply?.groups ?? [], visit, { ...s, feeds: BOARDS[s.board].feeds! });
    // The first read only shows that the page works; a page is judged after its first turn.
    if (cmd === 'scroll') {
      visit.turns++;
      visit.last = { ended: !reply || reply.atEnd || reply.onPage === 0, empty: !!reply && !lists && reply.onPage === 0 };
    }
    await this.update((all) => {
      const cur = all[s.sessionId];
      if (!cur) return;
      for (const i of items) cur.links[i.id] = i.url;
      Object.assign(cur, { visit, waiting, groups });
    });
    const from = group?.name ?? { SEARCH: 'Facebook search', FEED: visit.page.url === BOARDS[s.board].feeds!.home ? 'your home page' : 'your groups', GROUP: 'a group', MY_GROUPS: 'the list of your groups', FIND_GROUPS: 'public groups' }[kind];
    return { type: 'ITEMS', items, atEnd: false, hasNextPage: true, from };
  }

  private async goTo(s: Session, term: number, page: number): Promise<Reply> {
    await this.b.go(s.tabId, BOARDS[s.board].searchUrl({ term: s.terms[term], location: s.location, days: s.days, page, itemType: s.itemType }));
    await this.patch(s.sessionId, { term, page });
    return this.read({ ...s, term, page }, 'collect');
  }

  private async openJob(s: Session, itemId: string): Promise<Reply> {
    const url = Object.hasOwn(s.links, itemId) ? s.links[itemId] : undefined;
    if (!url || !onBoard(s.board, url)) return { type: 'ERROR', reason: 'BAD_REQUEST' };
    const tab = await this.b.openTab(s.windowId, url);
    try {
      const at = await this.b.loadedUrl(tab, LOAD_TIMEOUT_MS);
      const reply = onBoard(s.board, at) ? await this.b.read(tab, { cmd: 'detail', board: s.board, itemId, url }) : null;
      // A job page that can't be read is not a reason to stop the search.
      return { type: 'ITEMS', items: reply?.state === 'OK' ? reply.items : [], atEnd: false, hasNextPage: hasPage(s.board, s.itemType, s.page + 1) };
    } finally {
      await this.b.closeTab(tab);
    }
  }

  private async read(s: Session, cmd: 'collect' | 'scroll'): Promise<Reply> {
    const url = await this.b.loadedUrl(s.tabId, LOAD_TIMEOUT_MS);
    if (!(await this.b.load())[s.sessionId]) return this.closedReply(s.sessionId);
    if (!onBoard(s.board, url)) return { type: 'PAUSED', reason: 'LEFT_BOARD' };
    const seen = Object.keys(s.links);
    const reply = await this.b.read(s.tabId, { cmd, board: s.board, itemType: s.itemType, seen, expand: s.automatic && s.itemType === 'POST' });
    if (!(await this.b.load())[s.sessionId]) return this.closedReply(s.sessionId);
    if (!reply) return { type: 'ERROR', reason: 'PAGE_UNREADABLE' };
    if (reply.state !== 'OK') return { type: 'PAUSED', reason: reply.state };
    const items = reply.items.filter((i) => onBoard(s.board, i.url)).slice(0, Math.max(0, MAX_ITEMS - seen.length));
    await this.update((all) => {
      const cur = all[s.sessionId];
      if (cur) for (const i of items) cur.links[i.id] = i.url;
    });
    return {
      type: 'ITEMS', items, atEnd: reply.atEnd || reply.onPage === 0, hasNextPage: !reply.lastPage && hasPage(s.board, s.itemType, s.page + 1) && (reply.onPage > 0 || s.itemType === 'POST'),
      ...(reply.onPage === 0 && { note: reply.otherPage ? 'OTHER_PAGE' : 'NOTHING_SEEN' }),
    };
  }

  /** The session if it may still act; otherwise the reply that says why not. */
  private async live(owner: number, id: string): Promise<Session | Reply> {
    await this.sweep();
    const s = (await this.b.load())[id];
    if (!s) return this.closedReply(id);
    if (s.owner !== owner) return { type: 'ERROR', reason: 'BAD_REQUEST' };
    if (!(await this.b.windowExists(s.windowId))) {
      await this.forget(id, 'WINDOW_CLOSED');
      return this.closedReply(id);
    }
    return s;
  }

  private closedReply(id: string): Reply {
    return { type: 'CLOSED', reason: this.closed.get(id) ?? 'STOPPED' };
  }

  private async close(id: string, reason: CloseReason): Promise<void> {
    const s = (await this.b.load())[id];
    if (!s) return;
    await this.forget(id, reason);
    await this.b.closeWindow(s.windowId);
  }

  private async forget(id: string, reason: CloseReason): Promise<void> {
    this.closed.set(id, reason);
    await this.update((all) => {
      delete all[id];
    });
  }

  private patch(id: string, change: Partial<Session>): Promise<void> {
    return this.update((all) => {
      if (all[id]) Object.assign(all[id], change);
    });
  }

  /** Storage writes run one after another so parallel boards don't overwrite each other. */
  private update(change: (all: Record<string, Session>) => void): Promise<void> {
    const next = this.queue.then(async () => {
      const all = await this.b.load();
      change(all);
      await this.b.save(all);
    });
    this.queue = next.catch(() => undefined);
    return next;
  }
}
