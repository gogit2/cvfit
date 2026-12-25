import { Board, ItemType } from './jobs.models';

const enc = encodeURIComponent;

/** Plain search links for users without the extension (FR-008). */
export function searchLink(board: Board, type: ItemType, term: string, location: string): string {
  const both = [term, location].filter(Boolean).join(' ');
  switch (board) {
    case 'WUZZUF':
      return `https://wuzzuf.net/search/jobs/?q=${enc(term)}`;
    case 'INDEED':
      return `https://www.indeed.com/jobs?q=${enc(term)}&l=${enc(location)}`;
    case 'NAUKRIGULF':
      return `https://www.naukrigulf.com/${enc(slug(term))}-jobs${location ? `-in-${enc(slug(location))}` : ''}`;
    case 'LINKEDIN':
      return type === 'POST'
        ? `https://www.linkedin.com/search/results/content/?keywords=${enc(`hiring ${both}`)}`
        : `https://www.linkedin.com/jobs/search/?keywords=${enc(term)}&location=${enc(location)}`;
    case 'FACEBOOK':
      return `https://www.facebook.com/search/posts/?q=${enc(`hiring ${both}`)}`;
  }
}

function slug(text: string): string {
  return text.toLowerCase().trim().replace(/[^\p{L}\p{N}+#.]+/gu, '-').replace(/^-+|-+$/g, '');
}
