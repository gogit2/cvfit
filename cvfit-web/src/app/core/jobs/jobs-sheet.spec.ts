import { strFromU8, unzipSync } from 'fflate';

import { mergeJobs } from './job-merge';
import { JobEntry } from './jobs.models';
import { jobsSheet, jobsSheetName } from './jobs-sheet';
import { foundItem } from '../../testing/jobs-fixtures';

const entry = (id: string, over: Partial<JobEntry> = {}): JobEntry => ({
  ...foundItem(id), board: 'WUZZUF', label: 'STRONG_FIT', reason: 'Asks for Java.', quote: null, ...over,
});

function open(entries: JobEntry[]) {
  const files = unzipSync(jobsSheet(mergeJobs(entries), new Date(2026, 11, 25, 23, 30)));
  const parse = (path: string) => {
    const doc = new DOMParser().parseFromString(strFromU8(files[path]), 'application/xml');
    expect(doc.querySelector('parsererror')).toBeNull();
    return doc;
  };
  Object.keys(files).forEach(parse);
  const sheet = parse('xl/worksheets/sheet1.xml');
  const links = parse('xl/worksheets/_rels/sheet1.xml.rels');
  return { sheet, links, cell: (ref: string) => sheet.querySelector(`c[r="${ref}"]`)! };
}

describe('jobsSheet', () => {
  it('writes one row per job with the tracking columns', () => {
    const { sheet, links, cell } = open([entry('a', { date: '2 days ago' }), entry('b', { label: 'MAYBE' })]);
    const header = [...sheet.querySelectorAll('row[r="1"] t')].map((t) => t.textContent);
    expect(header).toEqual(['Fit', 'Job', 'Company', 'Place', 'Board', 'Posted', 'Saved on', 'Link', 'Status', 'Applied on', 'Notes', 'Why']);
    expect(['A2', 'B2', 'C2', 'D2', 'E2', 'F2', 'H2', 'I2', 'L2'].map((r) => cell(r).textContent)).toEqual([
      'Strong fit', 'Job a', 'Acme', 'Cairo', 'Wuzzuf', '2 days ago', 'Open job', 'To apply', 'Asks for Java.',
    ]);
    expect(cell('G2').textContent).toBe('46381'); // 25 Dec 2026 in Excel days
    expect(cell('A3').textContent).toBe('Maybe');
    expect(links.querySelector('Relationship')!.getAttribute('Target')).toBe('https://wuzzuf.net/jobs/p/a');
    expect(sheet.querySelector('dataValidation')!.getAttribute('sqref')).toBe('I2:I3');
  });

  it('keeps text from a job board as plain text', () => {
    const title = '=HYPERLINK("http://evil.test","x") <b>&\u0001 مطور';
    const { sheet, cell } = open([entry('a', { title })]);
    expect(cell('B2').getAttribute('t')).toBe('inlineStr');
    expect(cell('B2').textContent).toBe(title.replace('\u0001', ''));
    expect(sheet.querySelectorAll('sheetData f')).toHaveLength(0);
  });

  it('only links to web addresses and escapes them', () => {
    const { links, cell } = open([entry('a', { url: 'javascript:alert(1)' }), entry('b', { url: 'https://x.test/?a=1&b="2"' })]);
    const targets = [...links.querySelectorAll('Relationship')].map((r) => r.getAttribute('Target'));
    expect(targets).toEqual(['https://x.test/?a=1&b=%222%22']);
    expect(cell('H2').textContent).toBe('javascript:alert(1)');
  });

  it('names every board of a job found twice, and posts without a title', () => {
    const { cell } = open([entry('a'), entry('c', { title: 'Job a', board: 'INDEED' }), entry('p', { type: 'POST', title: null, board: 'LINKEDIN' })]);
    expect(cell('E2').textContent).toBe('Wuzzuf, Indeed');
    expect(cell('B3').textContent).toBe('Post on LinkedIn');
  });

  it('cuts text at the cell limit and names the file by local date', () => {
    expect(open([entry('a', { reason: 'x'.repeat(40_000) })]).cell('L2').textContent).toHaveLength(32_767);
    expect(jobsSheetName(new Date(2026, 0, 5, 23, 59))).toBe('cvfit-jobs-2026-01-05.xlsx');
  });
});
