import { Board, ItemType } from '../types';

export interface SearchQuery {
  term: string;
  location: string;
  /** 0-based result page. */
  page: number;
  itemType: ItemType;
}

export interface BoardRules {
  /** Registrable domain; the page must be on it or on a subdomain. */
  host: string;
  types: ItemType[];
  paged: boolean;
  searchUrl(q: SearchQuery): string;
  /** Pages the reader may look at. Messages, profiles and settings are never matched. */
  readable: RegExp;
  /** Item id from a link on the page, or null when the link is not an item. */
  itemId(url: URL, type: ItemType): string | null;
  /** The item's clean public link, without tracking data. */
  itemUrl(id: string, url: URL, type: ItemType): string;
  /** Path of a company link inside an ad card. */
  companyPath?: RegExp;
}

const enc = encodeURIComponent;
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

export const BOARDS: Record<Board, BoardRules> = {
  WUZZUF: {
    host: 'wuzzuf.net',
    types: ['AD'],
    paged: true,
    searchUrl: (q) => `https://wuzzuf.net/search/jobs/?q=${enc(q.term)}${q.page ? `&start=${q.page}` : ''}`,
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
      return `https://${site}.indeed.com/jobs?q=${enc(q.term)}&l=${enc(q.location)}${q.page ? `&start=${q.page * 10}` : ''}`;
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
  LINKEDIN: {
    host: 'linkedin.com',
    types: ['AD', 'POST'],
    paged: true,
    searchUrl: (q) =>
      q.itemType === 'POST'
        ? `https://www.linkedin.com/search/results/content/?keywords=${enc(`hiring ${q.term} ${q.location}`.trim())}`
        : `https://www.linkedin.com/jobs/search/?keywords=${enc(q.term)}&location=${enc(q.location)}${q.page ? `&start=${q.page * 25}` : ''}`,
    readable: /^\/(jobs\/(search|view|collections)|jobs\/[^/]*-jobs|search\/results\/content|feed\/update)/,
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
    companyPath: /^\/company\//,
  },
  FACEBOOK: {
    host: 'facebook.com',
    types: ['POST'],
    paged: false,
    searchUrl: (q) => `https://www.facebook.com/search/posts/?q=${enc(`hiring ${q.term} ${q.location}`.trim())}`,
    readable: /^\/(search\/posts|hashtag\/|groups\/[^/]+\/(search|posts|permalink)|groups\/[^/]+\/?$)/,
    itemId: (u) =>
      u.pathname.match(/\/(?:posts|permalink)\/([^/]+)/)?.[1] ??
      (/\/(permalink|story)\.php$/.test(u.pathname) ? u.searchParams.get('story_fbid') : null),
    itemUrl: (_id, u) => {
      const story = u.searchParams.get('story_fbid');
      const owner = u.searchParams.get('id');
      return story && owner ? `${clean(u)}?story_fbid=${enc(story)}&id=${enc(owner)}` : clean(u);
    },
  },
};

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
