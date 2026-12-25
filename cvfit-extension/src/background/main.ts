import { api } from '../api';
import { BOARDS } from '../boards/boards';
import { parseRequest } from '../bridge/messages';
import { PageRequest, Reply } from '../types';
import { Browser, HEARTBEAT_LIMIT_MS, Session, Sessions } from './sessions';

declare const __CVFIT_ORIGINS__: string[];

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
let placed = 0;

const real: Browser = {
  now: () => Date.now(),
  sleep,
  load: async () => ((await api.storage.session.get('sessions'))['sessions'] as Record<string, Session>) ?? {},
  save: (sessions) => api.storage.session.set({ sessions }),
  privateAllowed: () => api.extension.isAllowedIncognitoAccess(),
  siteAllowed: (host) => api.permissions.contains({ origins: [`https://*.${host}/*`] }),
  async openWindow(url, incognito) {
    // Side by side, so the pages stay visible and keep loading results.
    const offset = (placed++ % 5) * 60;
    const w = await api.windows.create({ url, incognito, focused: false, width: 1000, height: 800, left: offset, top: offset } as never).catch(() =>
      api.windows.create({ url, incognito, width: 1000, height: 800 }),
    );
    const tab = w.tabs?.[0] ?? (await api.tabs.query({ windowId: w.id }))[0];
    return { windowId: w.id!, tabId: tab.id! };
  },
  closeWindow: (id) => api.windows.remove(id).catch(() => undefined),
  windowExists: (id) => api.windows.get(id).then(() => true, () => false),
  async go(tabId, url) {
    const started = new Promise<void>((resolve) => {
      const listener = (id: number, info: { status?: string }) => {
        if (id === tabId && info.status === 'loading') done();
      };
      const done = () => {
        api.tabs.onUpdated.removeListener(listener);
        resolve();
      };
      api.tabs.onUpdated.addListener(listener);
      setTimeout(done, 3000);
    });
    await api.tabs.update(tabId, { url });
    await started;
  },
  openTab: async (windowId, url) => (await api.tabs.create({ windowId, url, active: false })).id!,
  closeTab: (id) => api.tabs.remove(id).catch(() => undefined),
  async loadedUrl(tabId, timeoutMs) {
    const end = Date.now() + timeoutMs;
    for (;;) {
      const tab = await api.tabs.get(tabId).catch(() => null);
      if (!tab) return undefined;
      const blank = !tab.url || tab.url === 'about:blank';
      if ((tab.status === 'complete' && !blank) || Date.now() >= end) return tab.url;
      await sleep(250);
    }
  },
  async read(tabId, command) {
    try {
      await api.scripting.executeScript({ target: { tabId }, files: ['reader.js'] } as never);
      return (await api.tabs.sendMessage(tabId, command)) ?? null;
    } catch {
      return null;
    }
  },
};

const sessions = new Sessions(real);

async function handle(owner: number, m: PageRequest): Promise<Reply> {
  switch (m.type) {
    case 'PING':
      return { type: 'PONG', version: api.runtime.getManifest().version, privateAllowed: await real.privateAllowed() };
    case 'OPEN_SETUP':
      await api.runtime.openOptionsPage();
      return { type: 'ALIVE', open: [] };
    case 'CHECK_ACCESS': {
      const allowed = await Promise.all(m.boards.map((b) => real.siteAllowed(BOARDS[b].host)));
      return { type: 'ACCESS', allowed: m.boards.filter((_, i) => allowed[i]) };
    }
    case 'OPEN': {
      const { type: _type, ...request } = m;
      await api.alarms.create('sweep', { periodInMinutes: 0.5 });
      return sessions.open(owner, request);
    }
    case 'COLLECT':
      return sessions.collect(owner, m.sessionId);
    case 'STEP':
      return sessions.step(owner, m.sessionId, m.step, m.result);
    case 'STOP':
      return sessions.stop(owner, m.sessionId);
    case 'HEARTBEAT':
      setTimeout(() => void sessions.sweep(), HEARTBEAT_LIMIT_MS + 1000);
      return sessions.heartbeat(owner);
  }
}

api.runtime.onMessage.addListener((raw: unknown, sender, sendResponse) => {
  const owner = sender.tab?.id;
  // Only our own bridge, on a CVFit page, may give commands.
  if (sender.id !== api.runtime.id || owner === undefined || !sender.url) return undefined;
  if (!__CVFIT_ORIGINS__.includes(new URL(sender.url).origin)) return undefined;
  if ((raw as { type?: unknown } | null)?.type === 'PAGE_GONE') {
    void sessions.pageGone(owner);
    return undefined;
  }
  const request = parseRequest(raw);
  if (!request) {
    sendResponse({ type: 'ERROR', reason: 'BAD_REQUEST' } satisfies Reply);
    return undefined;
  }
  handle(owner, request).then(sendResponse, () => sendResponse({ type: 'ERROR', reason: 'PAGE_UNREADABLE' } satisfies Reply));
  return true;
});

api.windows.onRemoved.addListener((id) => void sessions.windowClosed(id));
api.tabs.onRemoved.addListener((id) => void sessions.pageGone(id));
api.alarms.onAlarm.addListener(() => {
  void sessions.sweep().then(async () => {
    if (Object.keys(await real.load()).length === 0) await api.alarms.clear('sweep');
  });
});
