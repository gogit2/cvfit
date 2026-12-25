import { Board, ItemType } from './jobs.models';

const enc = encodeURIComponent;

/** Plain search links for users without the extension (FR-008). Date settings mirror the extension's boards.ts. */
export function searchLink(board: Board, type: ItemType, term: string, location: string, days = 90): string {
  const both = [term, location].filter(Boolean).join(' ');
  switch (board) {
    case 'WUZZUF':
      return `https://wuzzuf.net/search/jobs/?q=${enc(term)}${days <= 30 ? `&${enc('filters[post_date][0]')}=${days <= 7 ? 'within_1_week' : 'within_1_month'}` : ''}`;
    case 'INDEED':
      return `https://www.indeed.com/jobs?q=${enc(term)}&l=${enc(location)}${days <= 14 ? `&fromage=${days}` : ''}`;
    case 'NAUKRIGULF':
      return `https://www.naukrigulf.com/${enc(slug(term))}-jobs${location ? `-in-${enc(slug(location))}` : ''}`;
    case 'LINKEDIN':
      return type === 'POST'
        ? `https://www.linkedin.com/search/results/content/?keywords=${enc(`hiring ${both}`)}${days <= 30 ? `&datePosted=${enc(`"past-${days <= 1 ? '24h' : days <= 7 ? 'week' : 'month'}"`)}` : ''}&sortBy=${enc('"date_posted"')}`
        : `https://www.linkedin.com/jobs/search/?keywords=${enc(term)}&location=${enc(location)}&f_TPR=r${days * 86_400}`;
    case 'FACEBOOK':
      return `https://www.facebook.com/search/posts/?q=${enc(`hiring ${both}`)}`;
  }
}

/** Some posts show no link of their own; the extension then links to a search for their first words. */
export function isPostSearch(url: string): boolean {
  return /^https:\/\/www\.(?:facebook\.com\/search\/posts|linkedin\.com\/search\/results\/content)\//.test(url);
}

function slug(text: string): string {
  return text.toLowerCase().trim().replace(/[^\p{L}\p{N}+#.]+/gu, '-').replace(/^-+|-+$/g, '');
}
