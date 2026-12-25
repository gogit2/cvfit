import { BOARD_NAMES, Board, FitLabel, ItemType, JobEntry } from './jobs.models';

/** One job as shown in the list, with every place it was found. */
export interface MergedJob {
  key: string;
  best: JobEntry;
  sources: JobEntry[];
}

export interface JobFilter {
  board: Board | null;
  type: ItemType | null;
  label: FitLabel | null;
  showNoFit: boolean;
}

const ORDER: Record<FitLabel, number> = { STRONG_FIT: 0, MAYBE: 1, NOT_CHECKED: 2, NO_FIT: 3 };
const norm = (s: string | null) => (s ?? '').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Surest first: the title fits, and the place and date are known. */
const doubt = (e: JobEntry) => (e.match === 'TEXT' ? 2 : 0) + (e.placeUnknown ? 1 : 0) + (e.type === 'POST' && !e.date ? 1 : 0);

/** Same link, or same title, company and place. A missing detail never causes a merge (research R9). */
export function mergeJobs(entries: readonly JobEntry[]): MergedJob[] {
  const jobs: MergedJob[] = [];
  const index = new Map<string, MergedJob>();
  for (const e of entries) {
    const details = [e.title, e.company, e.place].map(norm);
    const keys = [`url:${e.url}`, ...(details.every(Boolean) ? [`job:${details.join('|')}`] : [])];
    const found = keys.map((k) => index.get(k)).find((j) => !!j);
    const job = found ?? { key: `${e.board}:${e.id}`, best: e, sources: [] };
    if (!found) jobs.push(job);
    job.sources.push(e);
    if (ORDER[e.label] < ORDER[job.best.label]) job.best = e;
    keys.forEach((k) => index.set(k, job));
  }
  return jobs.sort((a, b) => ORDER[a.best.label] - ORDER[b.best.label] || doubt(a.best) - doubt(b.best));
}

/** Posts often have no title. */
export function jobTitle(job: MergedJob): string {
  return job.best.title ?? `Post on ${BOARD_NAMES[job.best.board]}`;
}

export function filterJobs(jobs: readonly MergedJob[], f: JobFilter): MergedJob[] {
  return jobs.filter(
    (j) =>
      (f.board === null || j.sources.some((s) => s.board === f.board)) &&
      (f.type === null || j.best.type === f.type) &&
      (f.label !== null ? j.best.label === f.label : f.showNoFit || j.best.label !== 'NO_FIT'),
  );
}
