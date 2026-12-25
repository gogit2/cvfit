import { Board, FoundItem, ItemType, PauseReason, ReaderReply } from '../types';
import { BOARDS, onBoard } from './boards';

export const BATCH = 10;
export const MAX_TEXT = 2000;
const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'svg', 'IFRAME', 'INPUT', 'TEXTAREA', 'SELECT']);
const INLINE = new Set(['A', 'B', 'BDI', 'EM', 'I', 'MARK', 'SMALL', 'SPAN', 'STRONG', 'U']);
const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*';
const DATE_END = '(?=\\s*(?:$|[•·,]|at\\b))';
/**
 * A posting date in a card's text. Dates decide which jobs are left out, so words from the ad itself must
 * not match ("6 months contract", "apply before 20 Jan"): it needs "ago", or a line of its own.
 */
const DATE_TEXT = new RegExp(
  [
    '\\bjust (?:now|posted)\\b',
    '\\b(?:posted\\s+)?(?:an?|\\d+\\+?)\\s*(?:minute|hour|day|week|month|min|hr|mo|[hdwm])s?\\s+ago\\b',
    '^\\s*(?:posted\\s+)?(?:today|yesterday)\\b',
    `^\\s*\\d+\\s?(?:mo|yr|[hdwmy])${DATE_END}`,
    `^\\s*(?:posted(?:\\s+on)?:?\\s*)?(?:\\d{1,2}\\s+${MONTH}|${MONTH}\\s+\\d{1,2})(?:,?\\s+\\d{4})?${DATE_END}`,
    '^\\s*(?:منذ[^\\n]{1,20}|اليوم|أمس)',
  ].join('|'),
  'im',
);

/** Readable text of an element, with a line break between blocks. */
export function textOf(el: Element): string {
  let out = '';
  const walk = (node: Node): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      out += node.nodeValue ?? '';
      return;
    }
    if (!(node instanceof Element) || SKIP.has(node.tagName) || node.hasAttribute('hidden')) return;
    const block = !INLINE.has(node.tagName);
    if (block) out += '\n';
    node.childNodes.forEach(walk);
    out += block ? '\n' : ' ';
  };
  walk(el);
  return out
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l, i, all) => l && l !== all[i - 1])
    .join('\n');
}

const cut = (s: string | null | undefined, max: number): string | null => {
  const t = (s ?? '').replace(/\s+/g, ' ').trim();
  return t ? t.slice(0, max) : null;
};

/** Login page, captcha or block, judged from the page itself. The reader never interacts with them. */
export function pageProblem(doc: Document, url: string, hasItems: boolean): PauseReason | null {
  const path = URL.canParse(url) ? new URL(url).pathname : '';
  if (/^\/(login|authwall|checkpoint|uas\/login|signup|account\/login|auth)\b/i.test(path)) return 'LOGIN';
  if (hasItems) return null;
  const title = doc.title;
  if (
    /just a moment|security check|are you (a )?(human|robot)|verify you|captcha|additional verification/i.test(title) ||
    doc.querySelector('iframe[src*="captcha" i], iframe[src*="challenges.cloudflare.com"], #challenge-form, #challenge-running')
  ) {
    return 'CAPTCHA';
  }
  const text = (doc.body?.textContent ?? '').slice(0, 5000);
  if (/access denied|forbidden|^\s*403|request blocked|attention required/i.test(title) || /unusual traffic|you have been blocked/i.test(text)) {
    return 'BLOCKED';
  }
  return doc.querySelector('input[type="password"]') ? 'LOGIN' : null;
}

interface Hit {
  id: string;
  url: string;
  link: HTMLAnchorElement;
}

function hits(root: ParentNode, board: Board, type: ItemType, base: string): Hit[] {
  const out: Hit[] = [];
  root.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((link) => {
    const href = link.getAttribute('href') ?? '';
    if (!URL.canParse(href, base)) return;
    const u = new URL(href, base);
    if (!onBoard(board, u.href)) return;
    const id = BOARDS[board].itemId(u, type);
    if (id) out.push({ id: id.slice(0, 200), url: BOARDS[board].itemUrl(id, u, type), link });
  });
  return out;
}

/** The biggest box around a link that holds this item only. Survives changing class names. */
function cardOf(hit: Hit, all: Hit[], doc: Document): Element {
  let card: Element = hit.link;
  for (let el = hit.link.parentElement; el && el !== doc.body && el.tagName !== 'MAIN'; el = el.parentElement) {
    if (all.some((h) => h.id !== hit.id && el!.contains(h.link))) break;
    card = el;
    if (el.tagName === 'LI' || el.tagName === 'ARTICLE') break;
  }
  return card;
}

/** Ads and posts on the page, in page order, once each. */
export function readItems(doc: Document, url: string, board: Board, type: ItemType): FoundItem[] {
  const rules = BOARDS[board];
  if (!onBoard(board, url) || !rules.types.includes(type) || !rules.readable.test(new URL(url).pathname)) return [];
  return type === 'POST' ? readPosts(doc, url, board) : readAds(doc, url, board);
}

function readAds(doc: Document, url: string, board: Board): FoundItem[] {
  const all = hits(doc, board, 'AD', url);
  const out = new Map<string, FoundItem>();
  for (const hit of all) {
    if (out.has(hit.id)) continue;
    // The title link is the first link to this job that has text (logos link there too).
    const same = all.filter((h) => h.id === hit.id);
    const main = same.find((h) => cut(textOf(h.link), 300)) ?? hit;
    const card = cardOf(main, all, doc);
    const text = textOf(card).slice(0, MAX_TEXT);
    if (!text) continue;
    const title = cut(textOf(main.link), 300) ?? cut(main.link.getAttribute('aria-label'), 300);
    const companyPath = BOARDS[board].companyPath;
    const companyLink = companyPath
      ? [...card.querySelectorAll<HTMLAnchorElement>('a[href]')].find((a) => {
          const href = a.getAttribute('href') ?? '';
          return URL.canParse(href, url) && companyPath.test(new URL(href, url).pathname) && textOf(a);
        })
      : null;
    const company = companyLink ?? card.querySelector('[data-testid="company-name"], [class*="company" i]');
    const place = card.querySelector('[data-testid="text-location"], [class*="location" i]');
    out.set(hit.id, {
      id: hit.id,
      type: 'AD',
      title,
      company: cut(company && textOf(company), 200)?.replace(/\s*-$/, '') ?? null,
      place: cut(place && textOf(place), 200),
      date: dateOf(card, text),
      text,
      url: hit.url,
      full: false,
    });
  }
  return [...out.values()];
}

const POST_BOX = '[data-urn*="urn:li:activity:"], [data-urn*="urn:li:ugcPost:"], [role="article"], [aria-posinset], article';

function readPosts(doc: Document, url: string, board: Board): FoundItem[] {
  const out = new Map<string, FoundItem>();
  doc.querySelectorAll(POST_BOX).forEach((box) => {
    // Comments are boxes inside a post box; they are not posts.
    if (box.parentElement?.closest(POST_BOX)) return;
    const urn = box.getAttribute('data-urn')?.match(/urn:li:(?:activity|ugcPost):\d+/)?.[0];
    const hit = urn
      ? { id: urn, url: `https://www.linkedin.com/feed/update/${urn}/` }
      : hits(box, board, 'POST', url)[0];
    if (!hit || out.has(hit.id)) return;
    const text = textOf(box).slice(0, MAX_TEXT);
    if (text.length < 20) return;
    out.set(hit.id, {
      id: hit.id,
      type: 'POST',
      title: null,
      company: null,
      place: null,
      date: dateOf(box, text),
      text,
      url: hit.url,
      full: false,
    });
  });
  return [...out.values()];
}

function dateOf(card: Element, text: string): string | null {
  const time = card.querySelector('time');
  return cut(time?.getAttribute('datetime') ?? time?.textContent, 100) ?? cut(text.match(DATE_TEXT)?.[0], 100);
}

/** Full text of one job page, from its JSON-LD job data when present, else its main area. */
export function readDetail(doc: Document, url: string, itemId: string, itemUrl: string): FoundItem | null {
  const data = jobPosting(doc);
  const main = doc.querySelector('#jobDescriptionText, [class*="description" i], main, [role="main"]') ?? doc.body;
  let text = '';
  if (typeof data?.description === 'string') {
    // Parsed into an inert document: nothing in it can run or load.
    const parsed = new DOMParser().parseFromString(data.description, 'text/html');
    text = textOf(parsed.body);
    if (/^<|&lt;/.test(text)) text = textOf(new DOMParser().parseFromString(text, 'text/html').body);
  }
  if (text.length < 100 && main) text = textOf(main);
  if (!text) return null;
  const org = data?.hiringOrganization as { name?: unknown } | undefined;
  const title = typeof data?.title === 'string' ? data.title : textOf(doc.querySelector('h1') ?? doc.createElement('i'));
  return {
    id: itemId,
    type: 'AD',
    title: cut(title, 300),
    company: typeof org?.name === 'string' ? cut(org.name, 200) : null,
    place: null,
    date: typeof data?.datePosted === 'string' ? cut(data.datePosted, 100) : null,
    text: text.slice(0, MAX_TEXT),
    url: itemUrl,
    full: true,
  };
}

function jobPosting(doc: Document): Record<string, unknown> | null {
  for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const parsed: unknown = JSON.parse(s.textContent ?? '');
      const list = Array.isArray(parsed) ? parsed : [parsed, ...((parsed as { '@graph'?: unknown[] })?.['@graph'] ?? [])];
      const job = list.find((x) => (x as { '@type'?: unknown })?.['@type'] === 'JobPosting');
      if (job) return job as Record<string, unknown>;
    } catch {
      // Not valid JSON: ignore it and use the page text.
    }
  }
  return null;
}

/** New items on screen, at most one batch. */
export function collect(doc: Document, url: string, board: Board, type: ItemType, seen: readonly string[], bottom: boolean): ReaderReply {
  if (!onBoard(board, url)) return { state: 'LEFT_BOARD' };
  const all = readItems(doc, url, board, type);
  const problem = pageProblem(doc, url, all.length > 0);
  if (problem) return { state: problem };
  const known = new Set(seen);
  const fresh = all.filter((i) => !known.has(i.id));
  return { state: 'OK', items: fresh.slice(0, BATCH), atEnd: bottom && fresh.length <= BATCH, onPage: all.length };
}
