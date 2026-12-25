import { Board, FoundItem, Group, ItemType, PauseReason, ReaderReply } from '../types';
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
    const place = card.querySelector(BOARDS[board].placeBox ?? '[data-testid="text-location"], [class*="location" i]');
    out.set(hit.id, {
      id: hit.id,
      type: 'AD',
      title,
      company: cut(company && textOf(company), 200)?.replace(/\s*-$/, '') ?? null,
      place: cut(place && textOf(place), 200)?.replace(/\s+,/g, ',') ?? null,
      date: dateOf(card, text),
      text,
      url: hit.url,
      full: false,
    });
  }
  return [...out.values()];
}

/**
 * Boxes that hold one post. LinkedIn: `data-urn` until 2025, then `componentkey`. Facebook: numbered feed items
 * (`aria-posinset`) or `role="article"`, which newer pages also use for the comments inside a post.
 */
const POST_BOX = [
  '[data-urn*="urn:li:activity:"]', '[data-urn*="urn:li:ugcPost:"]', '[componentkey^="urn:li:activity"]', '[componentkey^="expanded"]',
  '[aria-posinset]', '[role="article"]', 'article',
].join(', ');
/** The words of a post; the way in when a page has none of the boxes above. */
const POST_TEXT = [
  '[data-testid="expandable-text-box"]', '[data-ad-rendering-role="story_message"]', '[data-ad-comet-preview="message"]', '[data-ad-preview="message"]',
].join(', ');
const LIST = 'main, [role="main"], [role="list"], [role="feed"], ul, ol, body';
const URN = /urn:li:(?:activity|ugcPost|share):\d+/;
const MIN_POST = 20;

function postBoxes(doc: Document): Element[] {
  // Comments are boxes inside a post box; they are not posts.
  const boxes = [...doc.querySelectorAll(POST_BOX)].filter((box) => !box.parentElement?.closest(POST_BOX));
  const texts = [...doc.querySelectorAll(POST_TEXT)].filter((t) => !t.parentElement?.closest(POST_TEXT));
  for (const text of texts) {
    if (boxes.some((b) => b.contains(text))) continue;
    // The biggest box around this text that holds no other post's text.
    let box = text;
    for (let el = text.parentElement; el && !el.matches(LIST); el = el.parentElement) {
      if (texts.some((t) => t !== text && el!.contains(t))) break;
      box = el;
    }
    boxes.push(box);
  }
  return boxes.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
}

/** LinkedIn keeps the post's id in attributes of the box or something inside it. */
function urnIn(box: Element): string | null {
  for (const el of [box, ...box.querySelectorAll('*')]) {
    for (const { value } of el.attributes) {
      if (!value.includes('urn')) continue;
      const urn = value.replace(/%3A/gi, ':').match(URN)?.[0];
      if (urn) return urn;
    }
  }
  return null;
}

/** Short stable id for a post that shows none of its own. */
function hash(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

const isComment = (hit: Hit): boolean => /[?&](?:reply_)?comment_id=/.test(hit.link.getAttribute('href') ?? '');

/** The link that leads to this post itself, not to its photo, a comment or a post it talks about. */
function bestLink(box: Element, links: readonly Hit[], base: string, board: Board): { id: string; url: string } | undefined {
  const blocks = wordBlocks(box);
  const own = links.filter((h) => !blocks.some((b) => b.contains(h.link)));
  const direct = own.find((h) => !isComment(h) && isPostLink(h.url));
  if (direct || board !== 'FACEBOOK') return direct ?? own.find((h) => !isComment(h)) ?? own[0];
  // A comment's address starts with the post's own address.
  const comment = own.find((h) => isComment(h) && isPostLink(h.url));
  if (comment) return comment;
  // Photos of a group post name the post they belong to.
  for (const { link } of own) {
    const u = new URL(link.getAttribute('href')!, base);
    const post = u.searchParams.get('set')?.match(/^(?:pcb|gm)\.(\d+)$/)?.[1];
    const group = u.searchParams.get('idorvanity');
    if (post && group && /^[\w.-]+$/.test(group)) return { id: post, url: `https://www.facebook.com/groups/${group}/posts/${post}/` };
  }
  return own.find((h) => !isComment(h));
}
const isPostLink = (url: string): boolean => /\/(?:posts|permalink)\/|\/(?:permalink|story)\.php|\/share\/p\/|\/feed\/update\//.test(url);

/**
 * Date links that don't lead to their post yet: Facebook fills in the address when the mouse is over the date.
 * Pointing at one opens nothing.
 */
export function dateLinks(doc: Document, url: string, board: Board): HTMLAnchorElement[] {
  if (board !== 'FACEBOOK' || !onBoard(board, url) || !BOARDS[board].readable.test(new URL(url).pathname)) return [];
  const here = new URL(url).pathname;
  return postBoxes(doc).flatMap((box) => {
    const link = bestLink(box, hits(box, board, 'POST', url), url, board);
    if (link && isPostLink(link.url)) return [];
    const words = wordBlocks(box)[0];
    const waiting = [...box.querySelectorAll<HTMLAnchorElement>('a')].filter((a) => {
      if (words && !(words.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_PRECEDING)) return false;
      const href = a.getAttribute('href') ?? '#';
      if (!URL.canParse(href, url)) return false;
      const u = new URL(href, url);
      return onBoard(board, u.href) && (u.pathname === '/' || u.pathname === here);
    });
    return waiting.slice(0, 2);
  });
}

function readPosts(doc: Document, url: string, board: Board, boxes: readonly Element[] = postBoxes(doc)): FoundItem[] {
  const out = new Map<string, FoundItem>();
  for (const real of boxes) {
    const links = hits(real, board, 'POST', url);
    // A comment on its own: its only links lead to comments.
    if (real.getAttribute('role') === 'article' && links.length > 0 && links.every(isComment)) continue;
    const box = real.cloneNode(true) as Element;
    box.querySelectorAll('[role="article"] [role="article"], [aria-posinset] [role="article"], [data-urn] article').forEach((c) => {
      // Older Facebook pages wrap the whole post in one article; only the ones after its text are comments.
      if (!c.querySelector(POST_TEXT)) c.remove();
    });
    // Facebook mixes single hidden letters into its dates.
    box.querySelectorAll('[aria-hidden="true"]').forEach((e) => {
      if ((e.textContent ?? '').trim().length <= 2) e.remove();
    });
    const post = postParts(box, board);
    const words = cut(post.message, 300) ?? '';
    if (words.length < MIN_POST) continue;
    const urn = board === 'LINKEDIN' ? urnIn(real) : null;
    const link = bestLink(real, links, url, board);
    // Facebook adds a post's link only when the mouse is over it, so a link must not change the id.
    const start = words.slice(0, 80);
    const id = urn ?? (board === 'LINKEDIN' ? link?.id : undefined) ?? `text-${hash(start)}`;
    if (out.has(id)) continue;
    out.set(id, {
      id,
      type: 'POST',
      title: postTitle(post.message),
      author: post.author,
      company: null,
      place: post.place,
      date: postDate(real, doc) ?? post.date ?? cut(real.querySelector('time')?.textContent, 100),
      text: post.text.slice(0, MAX_TEXT),
      // Without a link of its own, the best we can give is a search for the post's first words.
      url: urn ? `https://www.linkedin.com/feed/update/${urn}/` : (link?.url ?? BOARDS[board].findPost!(start)),
      full: false,
    });
  }
  return [...out.values()];
}

/** Buttons, counters and labels around a post, not words of the post. */
const POST_UI = new RegExp(
  `^(?:${[
    'facebook', 'comment as .*', 'تعليق باسم .*', 'ai (?:content|info)', 'sponsored', 'shared with .*', 'online status.*', 'active',
    'like', 'comment', 'share', 'send', 'repost', 'follow', 'connect', 'join', 'view job', 'play', 'mute', 'all reactions:?', 'most relevant',
    'see (?:more|less|translation|original)', '(?:…|\\.\\.\\.)?\\s*more', 'feed post.*', 'write a comment.*', '.+ and [\\d,]+ others?',
    '[\\d.,]+\\s*[km]?(?:\\s+(?:comments?|reposts?|shares?|reactions?|likes?|views?))?',
    'أعجبني', 'إعجاب', 'تعليق', 'مشاركة', 'متابعة', 'عرض المزيد', 'عرض الترجمة',
  ].join('|')})$`,
  'i',
);
const isUi = (line: string): boolean => POST_UI.test(line) || !/[\p{L}\p{N}]/u.test(line);

const MORE = /\s*(?:…|\.\.\.)?\s*(?:see (?:more|less)|(?:…|\.\.\.)\s*more|عرض (?:المزيد|أقل))\s*$/i;
/** "Sara Ali is feeling happy in Cairo, Egypt.", "Sara Ali shared a post." */
const DOING = /\s+(?:is|was|are)\s+(?:feeling|with|in|at|looking|celebrating|hiring)\b.*$|\s+(?:shared|added|posted|updated)\s+(?:an?|\d+|the|his|her|their)\b.*$/i;
const isName = (line: string): boolean =>
  /\p{L}.*\p{L}/u.test(line) && !isUi(line) && !DATE_TEXT.test(line) && !/^view\b|\b(?:likes?|reposted|commented|follows?|celebrates?)\b/i.test(line);

/** The blocks that hold a post's own words; a shared post has two. */
function wordBlocks(box: Element): Element[] {
  const marked = [...box.querySelectorAll(POST_TEXT)].filter((t) => !t.parentElement?.closest(POST_TEXT));
  if (marked.length) return marked;
  // No known marker: the longest text block is the message.
  let best: Element | null = null;
  for (const el of box.querySelectorAll('[dir="auto"]')) {
    if (textOf(el).length > Math.max(MIN_POST, best ? textOf(best).length : 0)) best = el;
  }
  return best ? [best] : [];
}

/** Splits a post into who and when (above its words), its words, and what is attached to it. */
function postParts(box: Element, board: Board): { author: string | null; place: string | null; date: string | null; message: string; text: string } {
  const blocks = wordBlocks(box);
  const all = textOf(box);
  const first = blocks.length ? textOf(blocks[0]) : all;
  const at = all.indexOf(first);
  const message = (blocks.length ? blocks.map((b) => textOf(b).replace(MORE, '')) : [all.split('\n').filter((l) => !isUi(l)).join('\n')])
    .filter(Boolean)
    .join('\n');
  const above = (at > 0 ? all.slice(0, at) : '').split(/[\n·•|]/).map((l) => l.trim());
  const date = above.map(slotDate).find(Boolean);
  // Facebook puts the page, group or person in a heading, among many hidden words.
  const heading = [...box.querySelectorAll('h2, h3, h4, h5, [data-ad-rendering-role="profile_name"], strong')]
    .filter((h) => !blocks.some((b) => b.contains(h)))
    .map((h) => textOf(h).split(/[\n·•]/)[0].trim())
    .find(isName);
  const who = heading ?? above.find(isName);
  const author = who?.replace(DOING, '');
  const place = who?.match(DOING)?.[0].match(/\b(?:in|at)\s+(\p{Lu}[^.]*)/u)?.[1];
  // LinkedIn attaches the job itself; what follows the words on Facebook is only comments and buttons.
  const attached = board === 'LINKEDIN' ? all.slice(Math.max(0, at) + first.length).split('\n').filter((l) => l && !isUi(l) && !message.includes(l)) : [];
  return { author: cut(author, 200), place: cut(place, 200), date: cut(date, 100), message, text: [message, ...attached].join('\n') };
}

/** Ids of the posts these "See more" buttons belong to. */
export function postIds(doc: Document, url: string, board: Board, buttons: readonly Element[]): string[] {
  if (!buttons.length) return [];
  const boxes = postBoxes(doc).filter((box) => buttons.some((b) => box.contains(b)));
  return readPosts(doc, url, board, boxes).map((i) => i.id);
}

/** "See more" inside a post's own words: the only thing the reader may press. Never a link, never in a comment. */
export function moreButtons(doc: Document, url: string, board: Board): HTMLElement[] {
  if (!BOARDS[board].types.includes('POST') || !BOARDS[board].readable.test(new URL(url).pathname)) return [];
  return postBoxes(doc).flatMap((box) =>
    wordBlocks(box).flatMap((words) =>
      [...words.querySelectorAll<HTMLElement>('[role="button"], button')].filter(
        (b) => !b.closest('a[href]') && !b.querySelector('a[href]') && /^(?:…|\.\.\.)?\s*(?:see more|more|عرض المزيد)$/i.test(textOf(b)),
      ),
    ),
  );
}

/** The first line that says something; "We're hiring!" alone needs the line after it. */
function postTitle(message: string): string | null {
  const all = message.split('\n');
  // A line of hashtags is a poor title when there is anything else.
  const plain = all.filter((l) => (l.match(/#/g) ?? []).length < 3);
  const lines = (plain.some((l) => /\p{L}{2}/u.test(l)) ? plain : all)
    .map((l) => l.replace(/#(\p{L})/gu, '$1').replace(/^[^\p{L}\p{N}.+(]+|[^\p{L}\p{N}.!?)+#]+$/gu, ''))
    .filter((l) => /\p{L}{2}/u.test(l));
  let title = lines[0] ?? '';
  for (let i = 1; title.length < 25 && i < Math.min(3, lines.length); i++) title += `${/[.!?:]$/.test(title) ? '' : ':'} ${lines[i]}`;
  if (title.length > 100) title = `${title.slice(0, 100).replace(/\s+\S*$/, '')}…`;
  return title || null;
}

const DAY_NAME = '(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?)(?:day)?';
const AR_MONTH = 'يناير|فبراير|مارس|أبريل|ابريل|إبريل|مايو|يونيو|يوليو|أغسطس|اغسطس|سبتمبر|أكتوبر|اكتوبر|نوفمبر|ديسمبر';
const CLOCK = '(?:,?\\s+(?:at\\s+)?\\d{1,2}:\\d{2}(?:\\s*[ap]\\.?m\\.?)?)?';
const SLOT_DATE = new RegExp(
  `^(?:${[
    'just now',
    '(?:about\\s+)?(?:an?|\\d+)\\s*(?:second|minute|hour|day|week|month|year|sec|min|hr|yr)s?\\s+ago',
    '\\d+\\s?(?:mins?|hrs?|mo|yrs?|[smhdwy])',
    `(?:today|yesterday)${CLOCK}`,
    `(?:last\\s+)?${DAY_NAME}${CLOCK}`,
    `(?:${MONTH}\\.?\\s+\\d{1,2}|\\d{1,2}\\s+${MONTH})(?:,?\\s+\\d{4})?${CLOCK}`,
    `\\d{1,2}\\s+(?:${AR_MONTH})(?:[،,]?\\s+\\d{4})?`,
    '(?:منذ|قبل)\\s.{1,20}', '(?:أمس|امس|اليوم|الآن)', '\\d+\\s?(?:ساعة|ساعات|دقيقة|دقائق|يوم|أيام|أسبوع|أسابيع|س|د|ي)',
  ].join('|')})(?=$|\\s*[·•,،|(]|\\s+(?:at|في)\\b)`,
  'i',
);

/** A date from a place where a date belongs, so forms that would be too loose in the text of a post are fine. */
export function slotDate(raw: string | null | undefined): string | null {
  const text = (raw ?? '')
    .normalize('NFKC')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\s+/g, ' ')
    .trim();
  if (!text || text.length > 100) return null;
  const spaced = text
    // Layout can swallow the spaces: "May17", "10hoursago".
    .replace(/(\p{L}{3,})(\d)/gu, '$1 $2')
    .replace(/(\d)(\p{L}{3,})/gu, '$1 $2')
    .replace(/((?:second|minute|hour|day|week|month|year)s?)ago\b/i, '$1 ago')
    .replace(/^(?:posted\s+)?(?:on\s+)?/i, '')
    .replace(new RegExp(`^${DAY_NAME},?\\s+(?=${MONTH}\\b|\\d)`, 'i'), '');
  return cut(spaced.match(SLOT_DATE)?.[0], 100);
}

/**
 * The date of a Facebook post: a link above its words. The age is in a label for screen readers, somewhere else
 * on the page; in a drawing; or only in the letters on screen.
 */
function postDate(box: Element, doc: Document): string | null {
  const words = wordBlocks(box)[0];
  // Below the words are comments, with dates of their own.
  const above = (el: Element): boolean => !words || !!(words.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING);
  const byId = (id: string) => doc.getElementById(id);
  for (const el of [...box.querySelectorAll('[aria-labelledby], [aria-label], [title], abbr, time')].filter(above)) {
    const labels = (el.getAttribute('aria-labelledby') ?? '').split(/\s+/).map((id) => id && byId(id)).filter((x): x is HTMLElement => !!x);
    for (const text of [el.getAttribute('aria-label'), el.getAttribute('title'), ...labels.flatMap((l) => [l.textContent, l.getAttribute('aria-label'), shownText(l)])]) {
      const date = slotDate(text);
      if (date) return date;
    }
  }
  for (const use of [...box.querySelectorAll('svg use')].filter(above)) {
    const date = slotDate(byId((use.getAttribute('xlink:href') ?? use.getAttribute('href') ?? '').slice(1))?.textContent);
    if (date) return date;
  }
  for (const link of [...box.querySelectorAll('a, [role="link"]')].filter(above)) {
    const date = slotDate(link.textContent) ?? slotDate(shownText(link));
    if (date) return date;
  }
  return null;
}

/** A short text as it looks on screen: letters in the order shown, without the ones that are not visible. */
function shownText(el: Element): string {
  if ((el.textContent ?? '').length > 400 || !('getBoundingClientRect' in Range.prototype)) return '';
  const area = el.getBoundingClientRect();
  const letters: { left: number; right: number; ch: string }[] = [];
  const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const style = getComputedStyle(node.parentElement!);
    if (style.visibility === 'hidden' || style.opacity === '0') continue;
    for (let i = 0; i < node.nodeValue!.length; i++) {
      const range = el.ownerDocument.createRange();
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const { left, right, top, bottom, width } = range.getBoundingClientRect();
      const middle = (top + bottom) / 2;
      if (width > 0 && middle > area.top && middle < area.bottom && left >= area.left - 1 && right <= area.right + 1) letters.push({ left, right, ch: node.nodeValue![i] });
    }
  }
  letters.sort((a, b) => a.left - b.left);
  return letters.map((l, i) => (i && l.left - letters[i - 1].right > 1.5 ? ' ' : '') + l.ch).join('').replace(/\s+/g, ' ').trim();
}

function dateOf(card: Element, text: string): string | null {
  // Bayt says "30+ days ago" for anything older, but keeps the real day in seconds.
  const seconds = Number(card.querySelector('[data-automation-jobactivedate]')?.getAttribute('data-automation-jobactivedate'));
  if (seconds > 1e9 && seconds < 1e10) return new Date(seconds * 1000).toISOString().slice(0, 10);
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

/** Pages that are not a search also show friends' own posts; only posts that offer a job leave the page. */
const HIRING =
  /hiring|\bhire\b|vacanc|looking for|seeking|\bjoin (?:our|us|the)\b|\bapply|\bcvs?\b|resume|\bjobs?\b|\bopenings?\b|open (?:position|role)|\bpositions?\b|recruit|wanted|needed|opportunit|مطلوب|توظيف|وظائف|وظيفة|تعيين|للتقديم|التقديم|سيرتك|السيرة/i;

/** Reads "Private" in the card around a group's link. */
function isClosed(link: Element, id: string): boolean {
  for (let el = link.parentElement; el && el.tagName !== 'BODY'; el = el.parentElement) {
    if ([...el.querySelectorAll('a[href*="/groups/"]')].some((a) => !a.getAttribute('href')!.includes(`/groups/${id}`))) return false;
    const kind = textOf(el).match(/(?:^|[\n·•])\s*(public|private|عامة?|خاصة?)(?![\p{L}])/iu)?.[1];
    if (kind) return /private|خاص/i.test(kind);
  }
  return false;
}

/** Links to groups, on the user's own list or in a search for groups. */
export function readGroups(doc: Document, url: string, board: Board): Group[] {
  const out = new Map<string, Group>();
  if (!onBoard(board, url) || !BOARDS[board].feeds) return [];
  doc.querySelectorAll<HTMLAnchorElement>('a[href*="/groups/"]').forEach((link) => {
    const href = link.getAttribute('href') ?? '';
    if (!URL.canParse(href, url) || !onBoard(board, new URL(href, url).href)) return;
    const id = new URL(href, url).pathname.match(/^\/groups\/([\w.-]+)\/?$/)?.[1];
    const name = cut(textOf(link).split('\n')[0], 200) ?? cut(link.getAttribute('aria-label'), 200);
    if (id && name && !/^(?:feed|joins|discover|create|search|notifications|categories)$/.test(id) && !/^(?:view|visit) group$/i.test(name) && !out.has(id)) {
      out.set(id, { id, name, ...(isClosed(link, id) && { closed: true }) });
    }
  });
  return [...out.values()];
}

/** New items on screen, at most one batch. */
export function collect(doc: Document, url: string, board: Board, type: ItemType, seen: readonly string[], bottom: boolean, folded: readonly string[] = [], max = BATCH): ReaderReply {
  if (!onBoard(board, url)) return { state: 'LEFT_BOARD' };
  const all = readItems(doc, url, board, type);
  const problem = pageProblem(doc, url, all.length > 0);
  if (problem) return { state: problem };
  // Posts still folded are read later, once they are close enough to unfold.
  const known = new Set([...seen, ...folded]);
  const feed = type === 'POST' && !!BOARDS[board].feeds && !/\/search\b/.test(new URL(url).pathname);
  const fresh = all.filter((i) => !known.has(i.id) && (!feed || HIRING.test(i.text.normalize('NFKC'))));
  const { nextLink } = BOARDS[board];
  const lastPage = !!nextLink && all.length > 0 && !doc.querySelector(nextLink);
  return { state: 'OK', ...(lastPage && { lastPage }), items: fresh.slice(0, max), atEnd: bottom && fresh.length <= max, onPage: all.length, otherPage: !BOARDS[board].readable.test(new URL(url).pathname) };
}
