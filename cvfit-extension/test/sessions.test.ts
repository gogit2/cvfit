import { beforeEach, describe, expect, it } from 'vitest';
import { Browser, Session, Sessions } from '../src/background/sessions';
import { FoundItem, OpenRequest, ReaderCommand, ReaderReply } from '../src/types';

const PAGE = 7;
const item = (id: string, url = `https://wuzzuf.net/jobs/p/${id}`): FoundItem => ({
  id, url, type: 'AD', title: id, company: null, place: null, date: null, text: 'SECRET JOB TEXT', full: false,
});

class FakeBrowser implements Browser {
  time = 1_000_000;
  stored: Record<string, Session> = {};
  privateOk = true;
  siteOk = true;
  windows = new Map<number, string>();
  incognito: boolean[] = [];
  tabs = new Map<number, string>();
  commands: ReaderCommand[] = [];
  visited: string[] = [];
  reply: ReaderReply | null = { state: 'OK', items: [item('a')], atEnd: false, onPage: 1 };
  private next = 100;
  now = () => this.time;
  sleep = async (ms: number) => void (this.time += ms);
  load = async () => structuredClone(this.stored);
  save = async (all: Record<string, Session>) => void (this.stored = structuredClone(all));
  privateAllowed = async () => this.privateOk;
  siteAllowed = async () => this.siteOk;
  openWindow = async (url: string, incognito: boolean) => {
    const windowId = this.next++;
    const tabId = this.next++;
    this.windows.set(windowId, url);
    this.tabs.set(tabId, url);
    this.incognito.push(incognito);
    this.visited.push(url);
    return { windowId, tabId };
  };
  closeWindow = async (id: number) => void this.windows.delete(id);
  windowExists = async (id: number) => this.windows.has(id);
  go = async (tab: number, url: string) => {
    this.tabs.set(tab, url);
    this.visited.push(url);
  };
  openTab = async (_w: number, url: string) => {
    this.tabs.set(++this.next, url);
    this.visited.push(url);
    return this.next;
  };
  closeTab = async (id: number) => void this.tabs.delete(id);
  loadedUrl = async (id: number) => this.tabs.get(id);
  read = async (_t: number, c: ReaderCommand) => {
    this.commands.push(c);
    return this.reply;
  };
}

const request = (over: Partial<OpenRequest> = {}): OpenRequest => ({
  sessionId: 's1', board: 'WUZZUF', itemType: 'AD', mode: 'INCOGNITO', minutes: 1, automatic: true,
  terms: ['java', 'backend'], location: 'Cairo', days: 90, ...over,
});

describe('Sessions', () => {
  let b: FakeBrowser;
  let s: Sessions;
  beforeEach(() => {
    b = new FakeBrowser();
    s = new Sessions(b);
  });

  it('opens a private window on the first search and reads new items', async () => {
    expect(await s.open(PAGE, request())).toEqual({ type: 'OPENED', deadline: 1_060_000, guided: false });
    expect(b.incognito).toEqual([true]);
    expect(b.visited).toEqual(['https://wuzzuf.net/search/jobs/?q=java']);
    expect(await s.collect(PAGE, 's1')).toMatchObject({ type: 'ITEMS', items: [{ id: 'a' }], hasNextPage: true });
    await s.collect(PAGE, 's1');
    expect(b.commands[1]).toMatchObject({ cmd: 'collect', seen: ['a'] });
    expect(JSON.stringify(b.stored)).not.toContain('SECRET JOB TEXT');
  });

  it('continues on the same Bayt page after a bot check, and offers no page after the last', async () => {
    await s.open(PAGE, request({ board: 'BAYT' }));
    b.reply = { state: 'CAPTCHA' };
    expect(await s.step(PAGE, 's1', { type: 'NEXT_PAGE' })).toEqual({ type: 'PAUSED', reason: 'CAPTCHA' });
    const visited = b.visited.length;
    b.reply = { state: 'OK', items: [], atEnd: true, onPage: 3, lastPage: true };
    expect(await s.collect(PAGE, 's1')).toMatchObject({ type: 'ITEMS', hasNextPage: false });
    expect(b.visited).toHaveLength(visited);
    expect(b.visited.at(-1)).toMatch(/page=2$/);
  });

  it('goes through the four post searches of a title, then stops offering more', async () => {
    await s.open(PAGE, request({ board: 'LINKEDIN', itemType: 'POST' }));
    b.reply = { state: 'OK', items: [], atEnd: true, onPage: 0 };
    const more: unknown[] = [];
    for (let i = 0; i < 3; i++) more.push(((await s.step(PAGE, 's1', { type: 'NEXT_PAGE' })) as { hasNextPage: boolean }).hasNextPage);
    expect(more).toEqual([true, true, false]);
    expect(new Set(b.visited).size).toBe(4);
    expect(await s.step(PAGE, 's1', { type: 'NEXT_PAGE' })).toEqual({ type: 'ERROR', reason: 'BAD_REQUEST' });
    expect(b.commands[0]).toMatchObject({ expand: true });
  });

  describe('guided Facebook search', () => {
    const post = (id: string) => ({ ...item(id, `https://www.facebook.com/groups/1/posts/${id}`), type: 'POST' as const });
    const ok = (over: object = {}): ReaderReply => ({ state: 'OK', items: [], atEnd: false, onPage: 2, ...over });
    const good = { read: 5, good: 2, old: 0 };
    const none = { read: 5, good: 0, old: 0 };
    const step = async (result = none) => {
      await s.heartbeat(PAGE);
      return s.step(PAGE, 's1', { type: 'SCROLL' }, result);
    };
    const start = (over: Partial<OpenRequest> = {}) =>
      s.open(PAGE, request({ board: 'FACEBOOK', itemType: 'POST', mode: 'OWN_ACCOUNT', minutes: 30, terms: ['Java developer'], location: 'Egypt', ...over }));
    const at = () => [...b.tabs.values()][0];

    it('does everything in one tab, after a login if needed', async () => {
      expect(await start()).toMatchObject({ guided: true });
      b.reply = { state: 'LOGIN' };
      expect(await s.collect(PAGE, 's1')).toEqual({ type: 'PAUSED', reason: 'LOGIN' });
      b.reply = ok({ items: [post('p')] });
      expect(await s.collect(PAGE, 's1')).toMatchObject({ items: [{ id: 'p' }], atEnd: false });
      for (let i = 0; i < 40; i++) await step();
      expect(b.tabs.size).toBe(1);
      expect(new Set(b.visited.map((u) => new URL(u).pathname))).toEqual(new Set(['/search/posts/', '/groups/joins/', '/search/groups/', '/', '/groups/feed/']));
      expect(b.commands.at(-1)).toMatchObject({ seen: ['p'] });
    });

    it('stays on a page with fitting posts, and leaves pages without any or with old ones', async () => {
      await start();
      b.reply = ok();
      const main = at();
      await step();
      await step(good);
      await step(good);
      expect(at()).toBe(main);
      expect(b.commands.map((c) => (c as { ms?: number }).ms)).toEqual([6000, 15_000, 15_000]);
      await step({ read: 8, good: 1, old: 6 });
      expect(at()).toContain('/groups/joins/');
    });

    it('always asks Facebook for new posts', async () => {
      await start();
      b.reply = ok();
      for (let i = 0; i < 40; i++) await step();
      const searches = b.visited.filter((u) => u.includes('/search/posts/')).map((u) => atob(new URL(u).searchParams.get('filters')!));
      expect(searches.length).toBeGreaterThan(4);
      expect(searches.every((f) => /recent_posts|creation_time/.test(f))).toBe(true);
    });

    it('looks into job groups of the user and public ones for the place, and stays with the good ones', async () => {
      await start({ terms: ['Java developer', 'Backend engineer'] });
      const groups: Record<string, object[]> = {
        '/groups/joins/': [{ id: '1', name: 'Family' }, { id: '2', name: 'Software Jobs' }, { id: '3', name: 'Java Developers Egypt', closed: true }],
        '/search/groups/': [{ id: '4', name: 'Java Jobs India' }, { id: '5', name: 'وظائف برمجة مصر' }, { id: '6', name: 'IT Jobs Cairo', closed: true }, { id: '3', name: 'Java Developers Egypt' }],
      };
      let from = '';
      b.read = async (tab, c) => {
        b.commands.push(c);
        from = b.tabs.get(tab)!;
        return ok({ groups: groups[new URL(from).pathname], items: [post(from)] });
      };
      let last = await step();
      const named: unknown[] = [];
      for (let i = 0; i < 40 && last.type === 'ITEMS' && !last.atEnd; i++) {
        if (from.includes('groups/3/')) named.push(last.items[0]?.group, last.from);
        last = await step(from.includes('groups/3/search') && from.includes('Java') && !named.includes('left') ? (named.push('left'), good) : none);
      }
      const inside = b.visited.filter((u) => /groups\/\d/.test(u)).map((u) => u.replace('https://www.facebook.com', '').replace(/&filters=.*/, ''));
      expect(inside).toEqual([
        '/groups/3/search/?q=Java%20developer', '/groups/3/search/?q=Backend%20engineer', '/groups/3/?sorting_setting=CHRONOLOGICAL',
        '/groups/2/search/?q=Java%20developer', '/groups/5/search/?q=Java%20developer',
      ]);
      expect(named).toContain('Java Developers Egypt');
      expect(new Set(b.visited).size).toBe(b.visited.length);
    });

    it('ends when every page is used', async () => {
      await start();
      b.reply = ok();
      b.reply = ok({ atEnd: true });
      let last = await step();
      for (let i = 0; i < 40 && last.type === 'ITEMS' && !last.atEnd; i++) last = await step();
      expect(last).toMatchObject({ type: 'ITEMS', atEnd: true, hasNextPage: false });
      expect(b.visited.at(-1)).toBe('https://www.facebook.com/groups/feed/');
      expect(JSON.stringify(b.stored)).not.toContain('SECRET JOB TEXT');
    });

    it('tries a filtered search without its filters when it shows nothing', async () => {
      await start({ days: 7 });
      b.reply = ok({ onPage: 0 });
      await step();
      await step();
      expect(b.visited[0]).toContain('filters=');
      expect(b.visited[1]).toBe('https://www.facebook.com/search/posts/?q=hiring+Java+developer+Egypt');
    });

    it('leaves the pages to the user when the user scrolls', async () => {
      expect(await s.open(PAGE, request({ board: 'FACEBOOK', itemType: 'POST', automatic: false }))).toMatchObject({ guided: false });
      await s.collect(PAGE, 's1');
      expect(b.visited).toHaveLength(1);
    });
  });

  it('never unfolds posts in a window the user controls', async () => {
    await s.open(PAGE, request({ board: 'LINKEDIN', itemType: 'POST', automatic: false }));
    await s.collect(PAGE, 's1');
    expect(b.commands[0]).toMatchObject({ expand: false });
  });

  it('says why nothing was read', async () => {
    await s.open(PAGE, request());
    b.reply = { state: 'OK', items: [], atEnd: false, onPage: 0, otherPage: true };
    expect(await s.collect(PAGE, 's1')).toMatchObject({ items: [], note: 'OTHER_PAGE' });
    b.reply = { state: 'OK', items: [], atEnd: false, onPage: 0, otherPage: false };
    expect(await s.collect(PAGE, 's1')).toMatchObject({ items: [], note: 'NOTHING_SEEN' });
    b.reply = { state: 'OK', items: [], atEnd: false, onPage: 3, otherPage: false };
    expect(await s.collect(PAGE, 's1')).not.toHaveProperty('note');
  });

  it('keeps the date range on every search page', async () => {
    await s.open(PAGE, request({ days: 7 }));
    await s.step(PAGE, 's1', { type: 'NEXT_PAGE' });
    await s.step(PAGE, 's1', { type: 'SEARCH', termIndex: 1 });
    expect(b.visited).toHaveLength(3);
    expect(b.visited.every((u) => u.includes('within_1_week'))).toBe(true);
  });

  it('refuses to open without private or site access', async () => {
    b.privateOk = false;
    expect(await s.open(PAGE, request())).toEqual({ type: 'ERROR', reason: 'NO_PRIVATE_ACCESS' });
    expect(await s.open(PAGE, request({ mode: 'OWN_ACCOUNT' }))).toMatchObject({ type: 'OPENED' });
    b.siteOk = false;
    expect(await s.open(PAGE, request({ sessionId: 's2', mode: 'OWN_ACCOUNT' }))).toEqual({ type: 'ERROR', reason: 'NO_SITE_ACCESS' });
    expect(b.windows.size).toBe(1);
  });

  it('runs each step at a calm pace', async () => {
    await s.open(PAGE, request());
    await s.collect(PAGE, 's1');
    const t = b.time;
    await s.step(PAGE, 's1', { type: 'SCROLL' });
    expect(b.time - t).toBeGreaterThanOrEqual(3000);
    expect(b.commands.at(-1)?.cmd).toBe('scroll');
    await s.step(PAGE, 's1', { type: 'NEXT_PAGE' });
    await s.step(PAGE, 's1', { type: 'SEARCH', termIndex: 1 });
    await s.step(PAGE, 's1', { type: 'OPEN_JOB', itemId: 'a' });
    expect(b.visited.slice(1)).toEqual([
      'https://wuzzuf.net/search/jobs/?q=java&start=1',
      'https://wuzzuf.net/search/jobs/?q=backend',
      'https://wuzzuf.net/jobs/p/a',
    ]);
    expect(b.time - t).toBeGreaterThanOrEqual(12_000);
    expect(b.tabs.size).toBe(1);
  });

  it('rejects unknown jobs, other pages and links that leave the board', async () => {
    await s.open(PAGE, request());
    b.reply = { state: 'OK', items: [item('evil', 'https://evil.io/x')], atEnd: true, onPage: 1 };
    expect(await s.collect(PAGE, 's1')).toMatchObject({ items: [] });
    for (const itemId of ['evil', 'nope', '__proto__']) {
      expect(await s.step(PAGE, 's1', { type: 'OPEN_JOB', itemId })).toEqual({ type: 'ERROR', reason: 'BAD_REQUEST' });
    }
    expect(await s.collect(99, 's1')).toEqual({ type: 'ERROR', reason: 'BAD_REQUEST' });
    await s.stop(99, 's1');
    expect(b.windows.size).toBe(1);
  });

  it('performs no page action in assisted mode', async () => {
    await s.open(PAGE, request({ board: 'LINKEDIN', automatic: false }));
    expect(await s.step(PAGE, 's1', { type: 'SCROLL' })).toEqual({ type: 'ERROR', reason: 'BAD_REQUEST' });
    expect(await s.step(PAGE, 's1', { type: 'SEARCH', termIndex: 1 })).toEqual({ type: 'ERROR', reason: 'BAD_REQUEST' });
    expect(b.commands).toEqual([]);
    expect(b.visited).toHaveLength(1);
  });

  it('pauses on login, captcha, block and when the window leaves the board, then continues', async () => {
    await s.open(PAGE, request());
    for (const state of ['LOGIN', 'CAPTCHA', 'BLOCKED'] as const) {
      b.reply = { state };
      expect(await s.collect(PAGE, 's1')).toEqual({ type: 'PAUSED', reason: state });
    }
    const tab = [...b.tabs.keys()][0];
    const reads = b.commands.length;
    b.tabs.set(tab, 'https://mail.example.com/');
    expect(await s.collect(PAGE, 's1')).toEqual({ type: 'PAUSED', reason: 'LEFT_BOARD' });
    expect(b.commands).toHaveLength(reads);
    b.tabs.set(tab, 'https://wuzzuf.net/search/jobs/?q=java');
    b.reply = { state: 'OK', items: [], atEnd: true, onPage: 0 };
    expect(await s.collect(PAGE, 's1')).toMatchObject({ type: 'ITEMS', atEnd: true, hasNextPage: false });
  });

  it('closes at the time limit, on Stop, and when CVFit is gone; keeps other boards open', async () => {
    await s.open(PAGE, request());
    await s.open(PAGE, request({ sessionId: 's2', minutes: 10 }));
    b.time += 60_000;
    expect(await s.heartbeat(PAGE)).toEqual({ type: 'ALIVE', open: ['s2'] });
    expect(await s.collect(PAGE, 's1')).toEqual({ type: 'CLOSED', reason: 'TIME_UP' });
    expect(b.windows.size).toBe(1);
    expect(await s.stop(PAGE, 's2')).toEqual({ type: 'CLOSED', reason: 'STOPPED' });
    expect(b.windows.size).toBe(0);

    await s.open(PAGE, request({ sessionId: 's3' }));
    b.time += 21_000;
    await s.sweep();
    expect(b.windows.size).toBe(0);
    await s.open(PAGE, request({ sessionId: 's4' }));
    await s.pageGone(PAGE);
    expect(b.windows.size).toBe(0);
  });

  it('notices a window the user closed', async () => {
    await s.open(PAGE, request());
    b.windows.clear();
    expect(await s.collect(PAGE, 's1')).toEqual({ type: 'CLOSED', reason: 'WINDOW_CLOSED' });
  });

  it('survives an unloaded background script', async () => {
    await s.open(PAGE, request());
    expect(await new Sessions(b).collect(PAGE, 's1')).toMatchObject({ type: 'ITEMS' });
  });
});
