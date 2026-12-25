import { allSearches, BOARDS, jobGroups, placeNames, SearchQuery, withoutFilters } from '../boards/boards';
import { Group, StepResult } from '../types';

/**
 * Which page a guided session reads next, all in one visit. Every page gets a short look first. The session stays
 * while a page gives fitting posts, then goes to the next page in line.
 */
export interface Page {
  url: string;
  kind: 'SEARCH' | 'GROUP' | 'FEED' | 'MY_GROUPS' | 'FIND_GROUPS';
  /** The group this page belongs to. */
  group?: Group;
}

/** The page being read, and how it did so far. */
export interface Visit {
  page: Page;
  turns: number;
  good: number;
  /** What the last turn saw, until CVFit says how good it was. */
  last?: { ended: boolean; empty: boolean };
  /** Nothing is left in line. */
  over?: boolean;
}

export const LOOK_MS = 6000;
export const TURN_MS = 15_000;
const MAX_TURNS = 12;
const MAX_GROUPS = 25;
/** This many old posts, when they are most of what was read, mean that only older ones follow. */
const OLD_POSTS = 4;

type Feeds = NonNullable<(typeof BOARDS)['FACEBOOK']['feeds']>;
export type Search = Omit<SearchQuery, 'term' | 'page'> & { terms: string[]; feeds: Feeds };

/** The first page, then the ones that wait. Groups found on the way go ahead of the searches. */
export function plan(q: Search, now: Date): Page[] {
  const first = { ...q, term: q.terms[0], page: 0 };
  const search = (url: string): Page => ({ url, kind: 'SEARCH' });
  const [main, ...searches] = allSearches('FACEBOOK', q, q.terms).map(search);
  const find = groupQueries(q).map((words): Page => ({ url: q.feeds.findGroups(words), kind: 'FIND_GROUPS' }));
  return [
    main,
    { url: q.feeds.myGroups, kind: 'MY_GROUPS' },
    search(q.feeds.allGroupsSearch(first)),
    search(q.feeds.datedSearch(first, now)),
    ...find,
    ...searches,
    ...q.terms.slice(1).map((term) => search(q.feeds.allGroupsSearch({ ...first, term }))),
    { url: q.feeds.home, kind: 'FEED' },
    { url: q.feeds.groupPosts, kind: 'FEED' },
  ];
}

function groupQueries({ terms, location }: Search): string[] {
  const place = placeNames(location);
  return [...new Set([`${terms[0]} jobs ${location}`, `${place.arabic ? 'وظائف' : 'jobs'} ${terms[0]} ${place.arabic ?? location}`, `software jobs ${location}`].map((w) => w.trim()))];
}

/** Whether a page has given what it can. */
export function finished(visit: Visit, result: StepResult): boolean {
  if (visit.page.kind === 'MY_GROUPS' || visit.page.kind === 'FIND_GROUPS' || !visit.last || visit.last.ended) return true;
  const old = result.old >= OLD_POSTS && result.old * 2 >= result.read;
  return old || result.good === 0 || visit.turns >= MAX_TURNS;
}

/** Puts groups in line, ahead of the general searches: best first, each one once. */
export function addGroups(waiting: Page[], known: string[], found: readonly Group[], visit: Visit, q: Search): void {
  const mine = visit.page.kind === 'MY_GROUPS';
  // Groups the user is not in only help when anyone can read them, and when they are about the right place.
  const usable = mine ? found : found.filter((g) => !g.closed && placeNames(q.location).fits(g.name));
  const fresh = jobGroups(usable, q.terms, q.location).filter((g) => !known.includes(g.id)).slice(0, MAX_GROUPS - known.length);
  known.push(...fresh.map((g) => g.id));
  const pages = fresh.map((group): Page => ({ url: q.feeds.groupSearch(group.id, q.terms[0]), kind: 'GROUP', group }));
  const after = waiting.map((p) => p.kind).lastIndexOf('GROUP') + 1;
  waiting.splice(after, 0, ...pages);
}

/** A group with fitting posts gets the other titles and its newest posts; a group without any is left alone. */
export function learn(waiting: Page[], visit: Visit, result: StepResult, q: Search): Page[] {
  const { group, url } = visit.page;
  const plain = visit.last?.empty ? withoutFilters(url) : null;
  if (plain) return [{ ...visit.page, url: plain }, ...waiting];
  if (!group) return waiting;
  if (visit.good > 0 && visit.good === result.good && visit.page.kind === 'GROUP' && url.includes(encodeURIComponent(q.terms[0]))) {
    const more = q.terms.slice(1).map((term): Page => ({ url: q.feeds.groupSearch(group.id, term), kind: 'GROUP', group }));
    return [...more, { url: q.feeds.newestInGroup(group.id), kind: 'FEED', group }, ...waiting];
  }
  return waiting;
}
