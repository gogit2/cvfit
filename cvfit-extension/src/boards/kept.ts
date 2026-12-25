import { FoundItem } from '../types';

/** What a post still misses: its date, or a link of its own instead of a search for its words. */
const score = (i: FoundItem): number => (i.date ? 1 : 0) + (/\/search\//.test(i.url) ? 0 : 1);
const COMPLETE = 2;

/**
 * Posts read from this page and not handed over yet. Social sites remove posts from the page while scrolling,
 * so everything seen is kept here until it is sent. Lives in the page's memory only.
 */
export class Kept {
  private readonly items = new Map<string, FoundItem>();
  /** Posts sent before they were complete: dates and links can load late. */
  private readonly unfinished = new Map<string, FoundItem>();
  private page = '';

  /** Another search in the same tab starts empty. */
  open(url: string): void {
    const page = url.split('#')[0];
    if (page !== this.page) this.items.clear();
    this.page = page;
  }

  /** Ids that need no more reading. */
  known(seen: readonly string[]): string[] {
    return seen.filter((id) => !this.unfinished.has(id));
  }

  add(found: readonly FoundItem[], seen: ReadonlySet<string>): void {
    for (const item of found) {
      const old = this.items.get(item.id) ?? this.unfinished.get(item.id);
      const best = old ? better(old, item) : item;
      // Sent before, and nothing new to say.
      if (seen.has(item.id) && !this.items.has(item.id) && (!old || score(best) <= score(old))) continue;
      this.items.set(item.id, best);
    }
  }

  get size(): number {
    return this.items.size;
  }

  take(max: number): FoundItem[] {
    const out = [...this.items.values()].slice(0, max);
    for (const item of out) {
      this.items.delete(item.id);
      if (score(item) === COMPLETE) this.unfinished.delete(item.id);
      else this.unfinished.set(item.id, item);
    }
    return out;
  }
}

function better(old: FoundItem, now: FoundItem): FoundItem {
  return {
    ...now,
    date: now.date ?? old.date,
    text: now.text.length >= old.text.length ? now.text : old.text,
    url: /\/search\//.test(now.url) ? old.url : now.url,
  };
}
