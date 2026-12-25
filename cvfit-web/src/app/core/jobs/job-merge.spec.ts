import { foundItem } from '../../testing/jobs-fixtures';
import { filterJobs, mergeJobs } from './job-merge';
import { searchLink } from './board-links';
import { Board, FitLabel, FoundItem, JobEntry } from './jobs.models';

const entry = (id: string, board: Board, label: FitLabel, over: Partial<FoundItem> = {}): JobEntry => ({
  ...foundItem(id, over), board, label, reason: '', quote: null,
});
const all = { board: null, type: null, label: null, showNoFit: false };

describe('mergeJobs', () => {
  it('merges the same job across boards and puts the best fit first', () => {
    const jobs = mergeJobs([
      entry('x', 'WUZZUF', 'NO_FIT', { title: 'Chef' }),
      entry('1', 'WUZZUF', 'MAYBE', { title: 'Java Developer' }),
      entry('2', 'INDEED', 'STRONG_FIT', { title: 'java developer ', company: 'ACME', url: 'https://eg.indeed.com/viewjob?jk=2' }),
    ]);
    expect(jobs.map((j) => j.best.id)).toEqual(['2', 'x']);
    expect(jobs[0].sources).toHaveLength(2);
  });

  it('never merges when a detail is missing', () => {
    expect(mergeJobs([
      entry('1', 'WUZZUF', 'MAYBE', { title: 'Dev', company: null }),
      entry('2', 'INDEED', 'MAYBE', { title: 'Dev', company: null }),
    ])).toHaveLength(2);
  });

  it('filters by board, type and fit, and hides no fit by default', () => {
    const jobs = mergeJobs([entry('1', 'WUZZUF', 'NO_FIT'), entry('2', 'LINKEDIN', 'MAYBE', { type: 'POST' })]);
    const ids = (f: object) => filterJobs(jobs, { ...all, ...f }).map((j) => j.best.id);
    expect(ids({})).toEqual(['2']);
    expect(ids({ showNoFit: true })).toEqual(['2', '1']);
    expect(ids({ label: 'NO_FIT' })).toEqual(['1']);
    expect(ids({ board: 'WUZZUF' })).toEqual([]);
    expect(ids({ type: 'POST' })).toEqual(['2']);
  });

  it('builds safe plain search links', () => {
    expect(searchLink('WUZZUF', 'AD', 'c++ & c#', '')).toBe('https://wuzzuf.net/search/jobs/?q=c%2B%2B%20%26%20c%23');
    expect(searchLink('LINKEDIN', 'POST', 'java', 'Cairo')).toContain('/search/results/content/');
  });
});
