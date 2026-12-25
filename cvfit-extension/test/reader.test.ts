import { describe, expect, it } from 'vitest';
import { BOARDS, onBoard } from '../src/boards/boards';
import { collect, readDetail, readItems, textOf } from '../src/boards/reader';
import { Board, ItemType } from '../src/types';

const page = (body: string, title = 'Jobs') => {
  const doc = document.implementation.createHTMLDocument(title);
  doc.body.innerHTML = body;
  return doc;
};
const search = (board: Board, itemType: ItemType = 'AD') =>
  BOARDS[board].searchUrl({ term: 'java developer', location: 'Cairo', days: 0, page: 0, itemType });

const WUZZUF = `<div id="app"><header><a href="/jobs/careers/Other">Other</a></header><div>
  <div class="css-1"><a href="/jobs/careers/Acme-1"><img></a><h2><a href="https://wuzzuf.net/jobs/p/abc-Java-Developer-Acme?o=1&l=sp">Java Developer</a></h2>
    <a href="https://wuzzuf.net/jobs/careers/Acme-1">Acme -</a><span class="css-loc">Maadi, Cairo, Egypt</span><div>3 days ago</div>
    <div><a href="/a/Java-Jobs">Java</a> · 2 - 4 Yrs of Exp</div><script>secret()</script></div>
  <div class="css-1"><h2><a href="/jobs/p/def-Chef-Hotel">شيف</a></h2><a href="/jobs/careers/Hotel-2">Hotel -</a><div>منذ يومين</div></div>
</div></div>`;

describe('posting date in the text', () => {
  const dateIn = (html: string) =>
    readItems(
      new DOMParser().parseFromString(`<ul><li><a href="/jobs/p/a-1">Java Developer</a>${html}</li></ul>`, 'text/html'),
      'https://wuzzuf.net/search/jobs/?q=java', 'WUZZUF', 'AD',
    )[0].date;
  it.each([
    ['<p>Cairo. Posted 3 days ago</p>', 'Posted 3 days ago'], ['<p>30+ days ago</p>', '30+ days ago'], ['<p>2w •</p>', '2w'], ['<p>1mo</p>', '1mo'],
    ['<p>20 Dec</p>', '20 Dec'], ['<p>December 20 at 5:00 PM</p>', 'December 20'], ['<p>منذ يومين</p>', 'منذ يومين'],
  ])('finds the date in %s', (html, date) => expect(dateIn(html)).toBe(date));
  it.each([
    '<p>6 months contract</p>', '<p>Apply before 20 Jan</p>', '<p>5 days a week</p>', '<p>Salary up to 5M per year</p>',
    '<p>20 Jan is the deadline</p>', '<p>شركة رائدة منذ 10 سنوات</p>',
  ])('takes no date from %s', (html) => expect(dateIn(html)).toBeNull());
});

describe('date range', () => {
  const at = (board: Board, days: number, itemType: ItemType = 'AD') =>
    new URL(BOARDS[board].searchUrl({ term: 'java', location: 'Cairo', days, page: 1, itemType })).searchParams;
  it('uses the search setting of boards that have one', () => {
    expect(at('WUZZUF', 3).get('filters[post_date][0]')).toBe('within_1_week');
    expect(at('WUZZUF', 14).get('filters[post_date][0]')).toBe('within_1_month');
    expect(at('INDEED', 3).get('fromage')).toBe('3');
    expect(at('LINKEDIN', 7).get('f_TPR')).toBe('r604800');
  });
  it('adds nothing for any time, or a range the board does not have', () => {
    expect([...at('WUZZUF', 0).keys()]).toEqual(['q', 'start']);
    expect(at('INDEED', 0).has('fromage') || at('INDEED', 30).has('fromage')).toBe(false);
    expect(at('LINKEDIN', 0).has('f_TPR')).toBe(false);
  });
});

describe('ad readers', () => {
  it('reads Wuzzuf cards with details taken from the page', () => {
    const items = readItems(page(WUZZUF), search('WUZZUF'), 'WUZZUF', 'AD');
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      id: 'abc-Java-Developer-Acme', title: 'Java Developer', company: 'Acme', date: '3 days ago',
      url: 'https://wuzzuf.net/jobs/p/abc-Java-Developer-Acme', full: false,
    });
    expect(items[0].text).toContain('2 - 4 Yrs of Exp');
    expect(items[0].text).not.toMatch(/secret|Chef|شيف/);
    expect(items[1]).toMatchObject({ title: 'شيف', company: 'Hotel', date: 'منذ يومين', place: null });
  });

  it('reads Indeed, NaukriGulf and LinkedIn cards', () => {
    const indeed = readItems(
      page(`<ul><li><h2><a data-jk="k1" href="/rc/clk?jk=k1&bb=x">Backend Dev</a></h2><span data-testid="company-name">Beta</span>
        <div data-testid="text-location">Cairo</div></li><li><a href="/viewjob?jk=k2">Nurse</a></li></ul>`),
      search('INDEED'), 'INDEED', 'AD');
    expect(indeed.map((i) => i.url)).toEqual(['https://eg.indeed.com/viewjob?jk=k1', 'https://eg.indeed.com/viewjob?jk=k2']);
    expect(indeed[0]).toMatchObject({ title: 'Backend Dev', company: 'Beta', place: 'Cairo' });

    const gulf = readItems(
      page('<div><div><a href="/java-developer-jobs-in-dubai-in-acme-1-to-3-years-jid-010203">Java Developer</a><p>Dubai</p></div><div><a href="/x-jid-9">B</a></div></div>'),
      search('NAUKRIGULF'), 'NAUKRIGULF', 'AD');
    expect(gulf.map((i) => i.id)).toEqual(['010203', '9']);

    const linkedin = readItems(
      page('<ul><li><a href="/jobs/view/java-developer-at-acme-4012345678?refId=t">Java Developer</a><time datetime="2026-12-20">5 days ago</time></li></ul>'),
      search('LINKEDIN'), 'LINKEDIN', 'AD');
    expect(linkedin[0]).toMatchObject({ id: '4012345678', url: 'https://www.linkedin.com/jobs/view/4012345678/', date: '2026-12-20' });
  });

  it('reads the full text of a job page and never runs its markup', () => {
    const doc = page(`<h1>Shown</h1><script type="application/ld+json">${JSON.stringify({
      '@type': 'JobPosting', title: 'Java Developer', datePosted: '2026-12-01', hiringOrganization: { name: 'Acme' },
      description: `<p>${'Build services. '.repeat(10)}</p><img src=x onerror="globalThis.hacked=1"><script>globalThis.hacked=1<\\/script>`,
    }).replace(/<\//g, '<\\/')}</script>`);
    const item = readDetail(doc, 'https://wuzzuf.net/jobs/p/abc', 'abc', 'https://wuzzuf.net/jobs/p/abc');
    expect(item).toMatchObject({ id: 'abc', title: 'Java Developer', company: 'Acme', full: true });
    expect(item!.text).toContain('Build services.');
    expect(item!.text.length).toBeLessThanOrEqual(2000);
    expect((globalThis as { hacked?: number }).hacked).toBeUndefined();
  });
});

describe('post readers', () => {
  it('reads LinkedIn posts but not their comments', () => {
    const items = readItems(
      page(`<div data-urn="urn:li:activity:71"><p>We are hiring a Java developer in Cairo!</p>
        <article data-urn="urn:li:activity:72">A comment that is long enough to be read</article></div>`),
      search('LINKEDIN', 'POST'), 'LINKEDIN', 'POST');
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: 'urn:li:activity:71', type: 'POST', url: 'https://www.linkedin.com/feed/update/urn:li:activity:71/' });
  });

  it('reads Facebook posts with a real link only, without tracking data', () => {
    const items = readItems(
      page(`<div role="article"><a href="/groups/9/posts/55/?__cft__=t">2d</a><p>We are hiring a Java developer</p></div>
        <div role="article"><a href="#">2d</a><p>Another post without any real link in it</p></div>`),
      search('FACEBOOK', 'POST'), 'FACEBOOK', 'POST');
    expect(items.map((i) => i.url)).toEqual(['https://www.facebook.com/groups/9/posts/55/']);
  });

  it('reads nothing on private or unrelated pages', () => {
    const body = '<div role="article"><a href="/groups/9/posts/55/">2d</a><p>We are hiring a Java developer</p></div>';
    for (const path of ['/messages/t/1', '/notifications', '/some.person', '/settings']) {
      expect(readItems(page(body), `https://www.facebook.com${path}`, 'FACEBOOK', 'POST')).toEqual([]);
    }
    for (const path of ['/messaging/', '/in/someone/', '/notifications/', '/feed/']) {
      expect(BOARDS.LINKEDIN.readable.test(path)).toBe(false);
    }
  });
});

describe('collect', () => {
  it('returns at most ten new items and marks the end', () => {
    const doc = page(`<ul>${Array.from({ length: 14 }, (_, i) => `<li><a href="/jobs/p/j${i}">Job ${i}</a></li>`).join('')}</ul>`);
    const first = collect(doc, search('WUZZUF'), 'WUZZUF', 'AD', [], true);
    expect(first).toMatchObject({ state: 'OK', atEnd: false, onPage: 14 });
    const ids = first.state === 'OK' ? first.items.map((i) => i.id) : [];
    expect(ids).toHaveLength(10);
    expect(collect(doc, search('WUZZUF'), 'WUZZUF', 'AD', ids, true)).toMatchObject({ atEnd: true, items: { length: 4 } });
  });

  it('reports login, captcha, block and leaving the board', () => {
    const at = (doc: Document, url: string) => collect(doc, url, 'LINKEDIN', 'AD', [], true).state;
    expect(at(page(''), 'https://www.linkedin.com/authwall?x=1')).toBe('LOGIN');
    expect(at(page('<input type="password">'), search('LINKEDIN'))).toBe('LOGIN');
    expect(at(page('', 'Just a moment...'), search('LINKEDIN'))).toBe('CAPTCHA');
    expect(at(page('', 'Access Denied'), search('LINKEDIN'))).toBe('BLOCKED');
    expect(at(page(''), 'https://evil-linkedin.com/jobs/search/')).toBe('LEFT_BOARD');
  });
});

describe('boards', () => {
  it('accepts only https pages of the board', () => {
    expect(onBoard('INDEED', 'https://eg.indeed.com/jobs')).toBe(true);
    for (const bad of ['http://indeed.com/', 'https://indeed.com.evil.io/', 'https://xindeed.com/', 'javascript:alert(1)', undefined]) {
      expect(onBoard('INDEED', bad)).toBe(false);
    }
  });

  it('builds search pages the reader may read, on the board itself', () => {
    for (const board of Object.keys(BOARDS) as Board[]) {
      for (const itemType of BOARDS[board].types) {
        for (const location of ['', 'Dubai']) {
          for (const n of [0, 2]) {
            const url = BOARDS[board].searchUrl({ term: 'c++ & java/مطور', location, days: 7, page: n, itemType });
            expect(onBoard(board, url)).toBe(true);
            expect(BOARDS[board].readable.test(new URL(url).pathname), url).toBe(true);
          }
        }
      }
    }
  });

  it('keeps blocks on separate lines', () => {
    expect(textOf(page('<div>A<b> b</b></div><p>C</p>').body)).toBe('A b\nC');
  });
});
