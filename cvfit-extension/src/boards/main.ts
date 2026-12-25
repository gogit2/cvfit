import { api } from '../api';
import { ReaderCommand, ReaderReply } from '../types';
import { BATCH, collect, readDetail } from './reader';
import { onBoard } from './boards';

/** Runs inside a board page. It can only read and scroll: there is no click or typing code here. */
const SCROLL_PAUSE_MS = 1500;
const MAX_SCROLLS = 6;
const LOAD_WAIT_MS = 8000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const atBottom = () => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 80;
const read = (c: Extract<ReaderCommand, { cmd: 'collect' | 'scroll' }>) =>
  collect(document, location.href, c.board, c.itemType, c.seen, atBottom());

async function run(c: ReaderCommand): Promise<ReaderReply> {
  if (c.cmd === 'detail') {
    if (!onBoard(c.board, location.href)) return { state: 'LEFT_BOARD' };
    await sleep(1000);
    const item = readDetail(document, location.href, c.itemId, c.url);
    return { state: 'OK', items: item ? [item] : [], atEnd: false, onPage: item ? 1 : 0 };
  }
  // Results often load after the page itself.
  let reply = read(c);
  for (let waited = 0; reply.state === 'OK' && reply.onPage === 0 && waited < LOAD_WAIT_MS; waited += 500) {
    await sleep(500);
    reply = read(c);
  }
  if (c.cmd === 'collect') return reply;
  for (let i = 0; i < MAX_SCROLLS && reply.state === 'OK' && reply.items.length < BATCH; i++) {
    const before = document.documentElement.scrollHeight;
    window.scrollBy({ top: Math.round(window.innerHeight * 0.8), behavior: 'smooth' });
    await sleep(SCROLL_PAUSE_MS);
    reply = read(c);
    if (reply.state === 'OK' && reply.atEnd && document.documentElement.scrollHeight === before) break;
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
