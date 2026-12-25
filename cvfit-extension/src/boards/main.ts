import { api } from '../api';
import { ReaderCommand, ReaderReply } from '../types';
import { BATCH, collect, dateLinks, moreButtons, pageProblem, postIds, readDetail, readGroups } from './reader';
import { Kept } from './kept';
import { onBoard } from './boards';

/**
 * Runs inside a board page. It can only read, scroll, unfold a post's "See more" and point at a post's date to get
 * its link; it never types or clicks anything else.
 */
const SCROLL_PAUSE_MS = 1500;
const MAX_SCROLLS = 6;
/** In a guided session, each turn gets this long, and scrolls on as soon as the new posts are read. */
const TURN_MS = 15_000;
const QUICK_PAUSE_MS = 700;
const MORE_WAIT_MS = 3000;
const TURN_ITEMS = 30;
const LOAD_WAIT_MS = 8000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const atBottom = () => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 80;
type ReadCommand = Extract<ReaderCommand, { cmd: 'collect' | 'scroll' }>;
const unfolded = new WeakSet<Element>();
const kept = new Kept();
const pointed = new WeakSet<Element>();

/** Facebook shows a post's address only while the mouse or the keyboard is on its date. */
async function showLinks(c: ReadCommand): Promise<void> {
  const near = dateLinks(document, location.href, c.board).filter((a) => !pointed.has(a) && Math.abs(a.getBoundingClientRect().top) < window.innerHeight * 2);
  if (!near.length) return;
  for (const a of near) {
    pointed.add(a);
    a.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
    a.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    a.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
  }
  await sleep(150);
  for (const a of near) {
    a.dispatchEvent(new PointerEvent('pointerout', { bubbles: true }));
    a.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
    a.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  }
}

async function read(c: ReadCommand): Promise<ReaderReply> {
  let folded: string[] = [];
  if (c.expand && onBoard(c.board, location.href)) {
    const near = moreButtons(document, location.href, c.board).filter((b) => !unfolded.has(b) && Math.abs(b.getBoundingClientRect().top) < window.innerHeight * 2);
    for (const button of near) {
      unfolded.add(button);
      button.click();
    }
    if (near.length) await sleep(300);
    await showLinks(c);
    folded = postIds(document, location.href, c.board, moreButtons(document, location.href, c.board).filter((b) => !unfolded.has(b)));
  }
  kept.open(location.href);
  const reply = collect(document, location.href, c.board, c.itemType, kept.known(c.seen), atBottom(), folded, Infinity);
  if (reply.state === 'OK') kept.add(reply.items, new Set(c.seen));
  return reply;
}

async function run(c: ReaderCommand): Promise<ReaderReply> {
  if (c.cmd === 'detail') {
    if (!onBoard(c.board, location.href)) return { state: 'LEFT_BOARD' };
    await sleep(1000);
    const item = readDetail(document, location.href, c.itemId, c.url);
    return { state: 'OK', items: item ? [item] : [], atEnd: false, onPage: item ? 1 : 0 };
  }
  if (c.cmd === 'groups') {
    if (!onBoard(c.board, location.href)) return { state: 'LEFT_BOARD' };
    let groups = readGroups(document, location.href, c.board);
    for (let waited = 0; groups.length < 3 && waited < LOAD_WAIT_MS; waited += 500) {
      await sleep(500);
      groups = readGroups(document, location.href, c.board);
    }
    const problem = pageProblem(document, location.href, groups.length > 0);
    if (problem) return { state: problem };
    // The list grows while scrolling.
    for (let i = 0; i < 3; i++) {
      window.scrollBy({ top: window.innerHeight, behavior: 'smooth' });
      await sleep(SCROLL_PAUSE_MS);
    }
    return { state: 'OK', items: [], atEnd: true, onPage: groups.length, groups: readGroups(document, location.href, c.board) };
  }
  // Results often load after the page itself.
  const quick = c.expand === true;
  let reply = await read(c);
  for (let waited = 0; reply.state === 'OK' && reply.onPage === 0 && waited < (quick ? LOAD_WAIT_MS * 0.75 : LOAD_WAIT_MS); waited += 500) {
    await sleep(500);
    reply = await read(c);
  }
  if (c.cmd === 'scroll' && reply.state === 'OK') reply = quick ? await scrollTurn(c, reply) : await scrollSome(c, reply);
  if (reply.state !== 'OK') return reply;
  const items = kept.take(quick ? TURN_ITEMS : BATCH);
  return { ...reply, items, atEnd: reply.atEnd && kept.size === 0, more: kept.size > 0 };
}

async function scrollSome(c: ReadCommand, first: ReaderReply): Promise<ReaderReply> {
  let reply = first;
  for (let i = 0; i < MAX_SCROLLS && reply.state === 'OK' && kept.size < BATCH; i++) {
    const before = document.documentElement.scrollHeight;
    window.scrollBy({ top: Math.round(window.innerHeight * 0.8), behavior: 'smooth' });
    await sleep(SCROLL_PAUSE_MS);
    reply = await read(c);
    if (reply.state === 'OK' && reply.atEnd && document.documentElement.scrollHeight === before) break;
  }
  return reply;
}

/** Scrolls less than a screen each time, so no post is passed without being read. */
async function scrollTurn(c: ReadCommand, first: ReaderReply): Promise<ReaderReply> {
  const end = Date.now() + (c.ms ?? TURN_MS);
  let reply = first;
  while (reply.state === 'OK' && Date.now() < end && kept.size < TURN_ITEMS) {
    const before = document.documentElement.scrollHeight;
    window.scrollBy({ top: Math.round(window.innerHeight * 0.85), behavior: 'smooth' });
    await sleep(QUICK_PAUSE_MS);
    // At the bottom: wait for the page to load more, but no longer than needed.
    for (let waited = 0; atBottom() && document.documentElement.scrollHeight === before && waited < MORE_WAIT_MS; waited += 300) await sleep(300);
    const grew = document.documentElement.scrollHeight !== before;
    reply = await read(c);
    if (reply.state !== 'OK') break;
    if (atBottom() && !grew) return { ...reply, atEnd: true };
    reply = { ...reply, atEnd: false };
  }
  return reply;
}

const flag = globalThis as { __cvfitReader?: boolean };
if (!flag.__cvfitReader) {
  flag.__cvfitReader = true;
  api.runtime.onMessage.addListener((message: ReaderCommand, sender, sendResponse) => {
    if (sender.id !== api.runtime.id) return undefined;
    run(message).then(sendResponse, () => sendResponse(null));
    return true;
  });
}
