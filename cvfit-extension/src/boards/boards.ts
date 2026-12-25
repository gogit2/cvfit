import { Board, Group, ItemType } from '../types';

export interface SearchQuery {
  term: string;
  location: string;
  /** Posted in the last N days, at most 90. Boards without such a search return everything; CVFit checks dates again. */
  days: number;
  /** 0-based result page. */
  page: number;
  itemType: ItemType;
}

export interface BoardRules {
  /** Registrable domain; the page must be on it or on a subdomain. */
  host: string;
  types: ItemType[];
  paged: boolean;
  /** How many "pages" a post search has: each one asks for the same job in other words. */
  postPages?: number;
  searchUrl(q: SearchQuery): string;
  /** Pages the reader may look at. Messages, profiles and settings are never matched. */
  readable: RegExp;
  /** Item id from a link on the page, or null when the link is not an item. */
  itemId(url: URL, type: ItemType): string | null;
  /** The item's clean public link, without tracking data. */
  itemUrl(id: string, url: URL, type: ItemType): string;
  /** Search for a post that shows no link of its own, by its first words. */
  findPost?(words: string): string;
  /** Pages besides the search that show the user job posts. Read in tabs of the same window, in automatic mode only. */
  feeds?: {
    groupPosts: string;
    home: string;
    myGroups: string;
    /** Same as typing in the search box of one group. */
    groupSearch(id: string, term: string): string;
    /** One group, newest posts first. */
    newestInGroup(id: string): string;
    /** Public groups by name. */
    findGroups(words: string): string;
    /** Search in the posts of all the user's groups. */
    allGroupsSearch(q: SearchQuery): string;
    /** Search in an exact period. */
    datedSearch(q: SearchQuery, now: Date): string;
  };
  /** Where an ad card shows its place, when the usual names would find something else. */
  placeBox?: string;
  /** Present on every result page but the last. */
  nextLink?: string;
  /** Path of a company link inside an ad card. */
  companyPath?: RegExp;
}

const enc = encodeURIComponent;

/** Wuzzuf has fixed periods: the smallest one that covers the range. */
const wuzzufDate = (days: number): string =>
  days <= 30 ? `&${enc('filters[post_date][0]')}=${days <= 7 ? 'within_1_week' : 'within_1_month'}` : '';
/** Indeed's longest period is 14 days. */
const indeedDate = (days: number): string => (days <= 14 ? `&fromage=${days}` : '');
const linkedInDate = (days: number): string => `&f_TPR=r${days * 86_400}`;

const linkedInPostDate = (days: number): string =>
  `${days <= 30 ? `&datePosted=${enc(`"past-${days <= 1 ? '24h' : days <= 7 ? 'week' : 'month'}"`)}` : ''}&sortBy=${enc('"date_posted"')}`;
/** The filters next to Facebook's search results, as its own links write them. */
const facebookFilter = (filters: Record<string, [name: string, args: string]>): string => {
  const all = Object.entries(filters).map(([key, [name, args]]) => [`${key}:0`, JSON.stringify({ name, args })]);
  return all.length ? `&filters=${enc(btoa(JSON.stringify(Object.fromEntries(all))))}` : '';
};
const RECENT: Record<string, [string, string]> = { recent_posts: ['recent_posts', ''] };
const facebookPeriod = (days: number, now: Date): Record<string, [string, string]> => {
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days);
  const part = (d: Date, name: string) => ({
    [`${name}_year`]: `${d.getFullYear()}`,
    [`${name}_month`]: `${d.getFullYear()}-${d.getMonth() + 1}`,
    [`${name}_day`]: `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`,
  });
  return { rp_creation_time: ['creation_time', JSON.stringify({ ...part(from, 'start'), ...part(now, 'end') })] };
};
/** Facebook's filters change; a filtered search that shows nothing is tried once without them. */
export function withoutFilters(url: string): string | null {
  const u = new URL(url);
  if (!u.searchParams.has('filters')) return null;
  u.searchParams.delete('filters');
  return u.href;
}

/** Arabic name of a country, and how its groups and posts call it. */
const ARAB_PLACES: readonly [string, RegExp][] = [
  ['مصر', /egypt|cairo|giza|alexandria|\beg\b|مصر|القاهرة|الجيزة|الاسكندرية|الإسكندرية/i],
  ['السعودية', /saudi|\bksa\b|riyadh|jeddah|dammam|khobar|السعودية|الرياض|جدة/i],
  ['الإمارات', /emirates|\buae\b|dubai|abu dhabi|sharjah|الإمارات|الامارات|دبي|أبو ظبي|ابوظبي/i],
  ['قطر', /qatar|doha|قطر|الدوحة/i],
  ['الكويت', /kuwait|الكويت/i],
  ['البحرين', /bahrain|manama|البحرين/i],
  ['سلطنة عمان', /\boman\b|muscat|سلطنة عمان|مسقط/i],
  ['الأردن', /jordan|amman|الأردن|الاردن/i],
];

export interface PlaceNames {
  arabic: string | null;
  /** Whether a name mentions the place; always true when no place was chosen. */
  fits(name: string): boolean;
}

export function placeNames(location: string): PlaceNames {
  const known = ARAB_PLACES.filter(([, re]) => re.test(location));
  const parts = words(location).filter((w) => w !== 'remote');
  return {
    arabic: known[0]?.[0] ?? null,
    fits: (name) => parts.length === 0 || known.some(([, re]) => re.test(name)) || words(name).some((w) => parts.includes(w)),
  };
}
const POST_PAGES = 4;
/** People announce the same job in different words, so one search misses most of it. */
function postQuery({ term, location, page }: SearchQuery): string {
  const { arabic } = placeNames(location);
  const phrases = [`hiring ${term}`, `${term} job vacancy`, arabic ? `مطلوب ${term}` : `${term} wanted`, `we are looking for ${term}`];
  const place = arabic && page % POST_PAGES === 2 ? arabic : location;
  return `${phrases[page % POST_PAGES]} ${place}`.trim();
}

/** Every search for these titles, the first wording of each title first. */
export function allSearches(board: Board, q: Omit<SearchQuery, 'term' | 'page'>, terms: readonly string[]): string[] {
  return Array.from({ length: BOARDS[board].postPages ?? 1 }, (_, page) => terms.map((term) => BOARDS[board].searchUrl({ ...q, term, page }))).flat();
}

const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}+#.]+/u).filter((w) => w.length > 1);
const skillsOf = (terms: readonly string[]) => new Set(terms.flatMap(words).filter((w) => !COMMON.has(w)));

const JOB_GROUP = /jobs?\b|hiring|career|vacanc|recruit|employ|opportunit|freelanc|internship|developer|engineer|programmer|software|\bit\b|وظائف|وظيفة|توظيف|شغل|فرص عمل|مطورين|مبرمجين|مهندسين/i;
const COMMON = new Set(['senior', 'junior', 'developer', 'engineer', 'manager', 'the', 'and', 'for']);

/** The user's groups that look useful for these titles, best first. */
export function jobGroups(groups: readonly Group[], terms: readonly string[], location: string): Group[] {
  const skills = skillsOf(terms);
  const score = ({ name }: Group) => {
    const named = words(name);
    const about = (JOB_GROUP.test(name) ? 2 : 0) + (named.some((w) => skills.has(w)) ? 3 : 0);
    return about && about + (location && placeNames(location).fits(name) ? 4 : 0);
  };
  return groups.map((g) => ({ g, s: score(g) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 12).map((x) => x.g);
}

const clean = (url: URL): string => `${url.origin}${url.pathname}`;
const slug = (s: string): string =>
  s.toLowerCase().trim().replace(/[^\p{L}\p{N}+#.]+/gu, '-').replace(/^-+|-+$/g, '');

/** Indeed has one site per country; the general site is used when the place is unknown. */
const INDEED_SITES: [RegExp, string][] = [
  [/egypt|cairo|alexandria|giza|مصر|القاهرة/i, 'eg'],
  [/emirates|\buae\b|dubai|abu dhabi|sharjah|الإمارات|دبي/i, 'ae'],
  [/saudi|\bksa\b|riyadh|jeddah|dammam|السعودية|الرياض/i, 'sa'],
  [/qatar|doha|قطر/i, 'qa'],
  [/kuwait|الكويت/i, 'kw'],
  [/bahrain|manama|البحرين/i, 'bh'],
  [/oman|muscat|عمان/i, 'om'],
  [/united kingdom|\buk\b|london/i, 'uk'],
  [/germany|berlin|munich/i, 'de'],
];

/** Bayt has one section per country, and a general one. */
const BAYT_PLACES: readonly [RegExp, string][] = [
  [/egypt|cairo|giza|alexandria|مصر|القاهرة|الجيزة|الاسكندرية|الإسكندرية/i, 'egypt'],
  [/emirates|\buae\b|dubai|abu dhabi|sharjah|الإمارات|الامارات|دبي|أبو ظبي/i, 'uae'],
  [/saudi|\bksa\b|riyadh|jeddah|dammam|khobar|السعودية|الرياض|جدة/i, 'saudi-arabia'],
  [/qatar|doha|قطر/i, 'qatar'],
  [/kuwait|الكويت/i, 'kuwait'],
  [/bahrain|manama|البحرين/i, 'bahrain'],
  [/\boman\b|muscat|سلطنة عمان|مسقط/i, 'oman'],
  [/jordan|amman|الأردن|الاردن/i, 'jordan'],
  [/lebanon|beirut|لبنان|بيروت/i, 'lebanon'],
  [/iraq|baghdad|العراق|بغداد/i, 'iraq'],
  [/morocco|casablanca|rabat|المغرب/i, 'morocco'],
  [/tunisia|تونس/i, 'tunisia'],
  [/algeria|algiers|الجزائر/i, 'algeria'],
  [/libya|tripoli|benghazi|ليبيا/i, 'libya'],
  [/pakistan|karachi|lahore/i, 'pakistan'],
  [/\bindia\b|mumbai|bangalore|delhi/i, 'india'],
];
const BAYT_CITIES: readonly [RegExp, string][] = [
  [/giza|الجيزة/i, 'giza-cairo'],
  [/cairo|القاهرة/i, 'cairo'],
  [/alexandria|الاسكندرية|الإسكندرية/i, 'alexandria'],
];

/** Only plain addresses: Bayt's robots.txt excludes its sort and filter settings, so CVFit checks dates itself. */
function baytSearch({ term, location, page }: SearchQuery): string {
  const country = BAYT_PLACES.find(([re]) => re.test(location))?.[1] ?? 'international';
  const city = country === 'egypt' ? BAYT_CITIES.find(([re]) => re.test(location))?.[1] : undefined;
  return `https://www.bayt.com/en/${country}/jobs/${enc(slug(term))}-jobs${city ? `-in-${city}` : ''}/${page ? `?page=${page + 1}` : ''}`;
}

export const BOARDS: Record<Board, BoardRules> = {
  WUZZUF: {
    host: 'wuzzuf.net',
    types: ['AD'],
    paged: true,
    searchUrl: (q) => `https://wuzzuf.net/search/jobs/?q=${enc(q.term)}${wuzzufDate(q.days)}${q.page ? `&start=${q.page}` : ''}`,
    readable: /^\/(search\/jobs|a\/|jobs\/p\/|internship\/)/,
    itemId: (u) => u.pathname.match(/^\/(?:jobs\/p|internship)\/([^/]+)/)?.[1] ?? null,
    itemUrl: (_id, u) => clean(u),
    companyPath: /^\/jobs\/careers\//,
  },
  INDEED: {
    host: 'indeed.com',
    types: ['AD'],
    paged: true,
    searchUrl: (q) => {
      const site = INDEED_SITES.find(([re]) => re.test(q.location))?.[1] ?? 'www';
      return `https://${site}.indeed.com/jobs?q=${enc(q.term)}&l=${enc(q.location)}${indeedDate(q.days)}${q.page ? `&start=${q.page * 10}` : ''}`;
    },
    readable: /^\/(jobs|q-|viewjob|rc\/clk|m\/)/,
    itemId: (u) => (/^\/(rc\/clk|viewjob|pagead\/clk|company\/)/.test(u.pathname) ? u.searchParams.get('jk') : null),
    itemUrl: (id, u) => `${u.origin}/viewjob?jk=${enc(id)}`,
    companyPath: /^\/cmp\//,
  },
  NAUKRIGULF: {
    host: 'naukrigulf.com',
    types: ['AD'],
    paged: true,
    searchUrl: (q) =>
      `https://www.naukrigulf.com/${enc(slug(q.term))}-jobs${q.location ? `-in-${enc(slug(q.location))}` : ''}${q.page ? `-${q.page + 1}` : ''}`,
    readable: /-jobs(-in-|-\d|$|\/)|-jid-/,
    itemId: (u) => u.pathname.match(/-jid-(\d+)/)?.[1] ?? null,
    itemUrl: (_id, u) => clean(u),
    companyPath: /-careers-|-jobs-by-|-recruiter/,
  },
  BAYT: {
    host: 'bayt.com',
    types: ['AD'],
    paged: true,
    searchUrl: baytSearch,
    readable: /^\/(?:en|ar)\/[a-z-]+\/jobs\//,
    itemId: (u) => u.pathname.match(/^\/(?:en|ar)\/[a-z-]+\/jobs\/.+-(\d{5,})\/?$/)?.[1] ?? null,
    itemUrl: (_id, u) => clean(u),
    placeBox: '.jb-label-location',
    nextLink: 'link[rel="next"]',
    companyPath: /^\/(?:en|ar)\/company\/./,
  },
  LINKEDIN: {
    host: 'linkedin.com',
    types: ['AD', 'POST'],
    paged: true,
    postPages: POST_PAGES,
    searchUrl: (q) =>
      q.itemType === 'POST'
        ? `https://www.linkedin.com/search/results/content/?keywords=${enc(postQuery(q))}${linkedInPostDate(q.days)}`
        : `https://www.linkedin.com/jobs/search/?keywords=${enc(q.term)}&location=${enc(q.location)}${linkedInDate(q.days)}${q.page ? `&start=${q.page * 25}` : ''}`,
    readable: /^\/(jobs\/(search|view|collections)|jobs\/[^/]*-jobs|search\/results\/(content|all)|feed\/update)/,
    itemId: (u, type) =>
      type === 'POST'
        ? (decodeURIComponent(u.pathname).match(/(urn:li:(?:activity|ugcPost|share):\d+)/)?.[1] ??
          u.pathname.match(/^\/posts\/.*-(?:activity|ugcPost|share)-(\d+)/)?.[1] ??
          null)
        : (u.pathname.match(/^\/jobs\/view\/(?:.*-)?(\d+)\/?$/)?.[1] ?? null),
    itemUrl: (id, u, type) =>
      type === 'POST'
        ? id.startsWith('urn:')
          ? `https://www.linkedin.com/feed/update/${id}/`
          : clean(u)
        : `https://www.linkedin.com/jobs/view/${id}/`,
    findPost: (words) => `https://www.linkedin.com/search/results/content/?keywords=${enc(`"${words}"`)}`,
    companyPath: /^\/company\//,
  },
  FACEBOOK: {
    host: 'facebook.com',
    types: ['POST'],
    paged: false,
    postPages: POST_PAGES,
    searchUrl: (q) => `https://www.facebook.com/search/posts/?q=${enc(postQuery(q))}${facebookFilter(RECENT)}`,
    feeds: {
      groupPosts: 'https://www.facebook.com/groups/feed/',
      home: 'https://www.facebook.com/?sk=h_chr',
      myGroups: 'https://www.facebook.com/groups/joins/',
      groupSearch: (id, term) =>
        `https://www.facebook.com/groups/${enc(id)}/search/?q=${enc(term)}${facebookFilter({ rp_chrono_sort: ['chronosort', ''] })}`,
      newestInGroup: (id) => `https://www.facebook.com/groups/${enc(id)}/?sorting_setting=CHRONOLOGICAL`,
      findGroups: (words) => `https://www.facebook.com/search/groups/?q=${enc(words)}${facebookFilter({ public_groups: ['public_groups', ''] })}`,
      allGroupsSearch: (q) => `https://www.facebook.com/search/posts/?q=${enc(q.term)}${facebookFilter({ ...RECENT, rp_author: ['my_groups_and_pages_posts', ''] })}`,
      datedSearch: (q, now) => `https://www.facebook.com/search/posts/?q=${enc(postQuery(q))}${facebookFilter(facebookPeriod(q.days, now))}`,
    },
    readable: /^\/(?:$|home\.php$)|^\/(search\/(posts|top)|hashtag\/|groups\/[^/]+\/(search|posts|permalink)|groups\/[^/]+\/?$)/,
    itemId: (u) =>
      u.pathname.match(/\/(?:posts|permalink)\/([^/]+)/)?.[1] ??
      u.pathname.match(/^\/(?:reel|share\/p|[^/]+\/videos)\/([^/]+)/)?.[1] ??
      (/\/(permalink|story)\.php$/.test(u.pathname) ? u.searchParams.get('story_fbid') : null) ??
      (/^\/photo(\/|\.php)?$/.test(u.pathname) ? u.searchParams.get('fbid') : null),
    itemUrl: (_id, u) => {
      const story = u.searchParams.get('story_fbid');
      const owner = u.searchParams.get('id');
      const photo = u.searchParams.get('fbid');
      if (photo) return `${clean(u)}?fbid=${enc(photo)}`;
      return story && owner ? `${clean(u)}?story_fbid=${enc(story)}&id=${enc(owner)}` : clean(u);
    },
    findPost: (words) => `https://www.facebook.com/search/posts/?q=${enc(words)}`,
  },
};

/** Older jobs are never searched for, on any board. */
export const MAX_DAYS = 90;

/** Whether there is a page after this one. */
export function hasPage(board: Board, type: ItemType, page: number): boolean {
  const { paged, postPages } = BOARDS[board];
  return type === 'POST' ? page < (postPages ?? 1) : paged;
}

export const BOARD_MATCHES: string[] = Object.values(BOARDS).map((b) => `https://*.${b.host}/*`);

export function isBoard(value: unknown): value is Board {
  return typeof value === 'string' && Object.hasOwn(BOARDS, value);
}

/** True for https pages of the board itself. */
export function onBoard(board: Board, url: string | undefined): boolean {
  if (!url || !URL.canParse(url)) return false;
  const u = new URL(url);
  const host = BOARDS[board].host;
  return u.protocol === 'https:' && (u.hostname === host || u.hostname.endsWith(`.${host}`));
}
