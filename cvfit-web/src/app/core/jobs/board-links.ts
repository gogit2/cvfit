import { Board, ItemType } from './jobs.models';

const enc = encodeURIComponent;

/** Plain search links for users without the extension (FR-008). Date settings mirror the extension's boards.ts. */
export function searchLink(board: Board, type: ItemType, term: string, location: string, days = 0): string {
  const both = [term, location].filter(Boolean).join(' ');
  switch (board) {
    case 'WUZZUF':
      return `https://wuzzuf.net/search/jobs/?q=${enc(term)}${days ? `&${enc('filters[post_date][0]')}=${days <= 7 ? 'within_1_week' : 'within_1_month'}` : ''}`;
    case 'INDEED':
      return `https://www.indeed.com/jobs?q=${enc(term)}&l=${enc(location)}${days && days <= 14 ? `&fromage=${days}` : ''}`;
    case 'NAUKRIGULF':
      return `https://www.naukrigulf.com/${enc(slug(term))}-jobs${location ? `-in-${enc(slug(location))}` : ''}`;
    case 'LINKEDIN':
      return type === 'POST'
        ? `https://www.linkedin.com/search/results/content/?keywords=${enc(`hiring ${both}`)}`
        : `https://www.linkedin.com/jobs/search/?keywords=${enc(term)}&location=${enc(location)}${days ? `&f_TPR=r${days * 86_400}` : ''}`;
    case 'FACEBOOK':
      return `https://www.facebook.com/search/posts/?q=${enc(`hiring ${both}`)}`;
  }
}

function slug(text: string): string {
  return text.toLowerCase().trim().replace(/[^\p{L}\p{N}+#.]+/gu, '-').replace(/^-+|-+$/g, '');
}
