import { describe, expect, it } from 'vitest';
import { BOARDS, onBoard } from '../src/boards/boards';
import { collect, dateLinks, moreButtons, postIds, readDetail, readGroups, slotDate, readItems, textOf } from '../src/boards/reader';
import { Board, ItemType } from '../src/types';

const page = (body: string, title = 'Jobs') => {
  const doc = document.implementation.createHTMLDocument(title);
  doc.body.innerHTML = body;
  return doc;
};
const search = (board: Board, itemType: ItemType = 'AD') =>
  BOARDS[board].searchUrl({ term: 'java developer', location: 'Cairo', days: 90, page: 0, itemType });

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
    expect([1, 3, 30].map((d) => at('LINKEDIN', d, 'POST').get('datePosted'))).toEqual(['"past-24h"', '"past-week"', '"past-month"']);
    expect(atob(at('FACEBOOK', 7, 'POST').get('filters')!)).toContain('recent_posts');
  });
  it('adds nothing for a range the board does not have, but asks for new posts', () => {
    expect(at('WUZZUF', 90).has('filters[post_date][0]') || at('INDEED', 90).has('fromage') || at('LINKEDIN', 90, 'POST').has('datePosted')).toBe(false);
    expect(at('LINKEDIN', 90).get('f_TPR')).toBe('r7776000');
    expect(at('LINKEDIN', 90, 'POST').get('sortBy')).toBe('"date_posted"');
    expect(atob(at('FACEBOOK', 90, 'POST').get('filters')!)).toContain('recent_posts');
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

  describe('Bayt', () => {
    const at = (location: string, page = 0) => BOARDS.BAYT.searchUrl({ term: 'Java Developer', location, days: 90, page, itemType: 'AD' });
    const card = (id: string, company: string) => `<li data-js-job data-job-id="${id}"><h2><a href="https://www.bayt.com/en/egypt/jobs/java-developer-${id}/">Java Developer</a></h2>
      <div class="job-company-location-wrapper"><div>${company}</div></div><div class="jb-descr">Summary: Build services.</div>
      <dl><dt class="jb-label-location job-company-location-wrapper"><a href="/en/egypt/jobs/java-developer-jobs-in-cairo/"><span>Cairo</span></a>, <a href="/en/egypt/jobs/java-developer-jobs/"><span>Egypt</span></a></dt></dl>
      <span data-automation-jobactivedate="1763942400">30+ days ago</span></li>`;
    const list = `<ul>${card('75744063', '<a href="/en/company/ibm-1501534/">IBM</a>')}${card('73698507', '<a>SSC</a>')}</ul>`;

    it('opens the plain page of the country or city', () => {
      expect(at('Egypt')).toBe('https://www.bayt.com/en/egypt/jobs/java-developer-jobs/');
      expect(at('Cairo, Egypt', 1)).toBe('https://www.bayt.com/en/egypt/jobs/java-developer-jobs-in-cairo/?page=2');
      expect(at('الرياض')).toContain('/en/saudi-arabia/jobs/');
      expect(at('')).toContain('/en/international/jobs/');
    });
    it('reads company, place and the real date, with or without a company link', () => {
      const items = readItems(page(list), at('Egypt'), 'BAYT', 'AD');
      expect(items.map((i) => [i.id, i.company])).toEqual([['75744063', 'IBM'], ['73698507', 'SSC']]);
      expect(items[0]).toMatchObject({ title: 'Java Developer', place: 'Cairo, Egypt', date: '2025-11-24', url: 'https://www.bayt.com/en/egypt/jobs/java-developer-75744063/' });
    });
    it('knows the last page', () => {
      const doc = page(list);
      expect(collect(doc, at('Egypt'), 'BAYT', 'AD', [], true)).toMatchObject({ lastPage: true });
      doc.head.innerHTML += '<link rel="next" href="?page=2">';
      expect(collect(doc, at('Egypt'), 'BAYT', 'AD', [], true)).not.toHaveProperty('lastPage');
    });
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

  it('reads Facebook posts, without tracking data in links', () => {
    const items = readItems(
      page(`<div role="article"><a href="/groups/9/posts/55/?__cft__=t">2d</a><p>We are hiring a Java developer</p></div>
        <div role="article"><a href="#">2d</a><p>Another post without any real link in it</p></div>`),
      search('FACEBOOK', 'POST'), 'FACEBOOK', 'POST');
    expect(items.map((i) => i.url)).toEqual([
      'https://www.facebook.com/groups/9/posts/55/',
      `https://www.facebook.com/search/posts/?q=${encodeURIComponent('2d Another post without any real link in it')}`,
    ]);
  });

  it('reads LinkedIn pages that have component keys instead of data-urn', () => {
    const post = (key: string, inner: string) => `<div><div ${key}><p>Sara Ali</p><p>2d • </p><div data-testid="expandable-text-box">${inner}</div></div></div>`;
    const items = readItems(
      page(`<main><div role="list">
        ${post('componentkey="expandedAbC1"', 'We are hiring a Java developer in Cairo!')}
        ${post('componentkey="x9"', 'Looking for a backend engineer, remote.<a componentkey="urn:li:activity:88">1 comment</a>')}
        ${post('', 'Our team needs a Spring Boot developer now')}</div></main>`),
      search('LINKEDIN', 'POST'), 'LINKEDIN', 'POST');
    expect(items).toHaveLength(3);
    expect(items[0]).toMatchObject({ date: '2d', url: expect.stringContaining('/search/results/content/?keywords=%22We%20are%20hiring') });
    expect(items[0]).toMatchObject({ author: 'Sara Ali', title: 'We are hiring a Java developer in Cairo!', text: 'We are hiring a Java developer in Cairo!' });
    expect(items[1]).toMatchObject({ id: 'urn:li:activity:88', url: 'https://www.linkedin.com/feed/update/urn:li:activity:88/' });
    expect(items[2].text).not.toContain('backend engineer');
  });

  const FACEBOOK = (href: string, comments = '') => `<span id="d1">3 days ago</span><div><div aria-posinset="1"><h3><a href="/sara">Sara Ali</a></h3>
    <a href="${href}"><span aria-labelledby="d1"><b aria-hidden="true">k</b></span></a>
    <div data-ad-rendering-role="story_message">We are hiring a Java developer in Cairo</div>${comments}</div></div>`;
  const readFacebook = (html: string) => readItems(page(html), search('FACEBOOK', 'POST'), 'FACEBOOK', 'POST');

  it('reads Facebook posts whose link is hidden, with the date and without comments', () => {
    const comment = '<div role="article"><a href="/groups/9/posts/55/?comment_id=3">1h</a>I am interested in this role, call me</div>';
    const [item, ...rest] = readFacebook(FACEBOOK('/?__cft__[0]=abc', comment));
    expect(rest).toEqual([]);
    expect(item).toMatchObject({ date: '3 days ago', url: 'https://www.facebook.com/groups/9/posts/55/' });
    expect(item).toMatchObject({ author: 'Sara Ali', title: 'We are hiring a Java developer in Cairo', text: 'We are hiring a Java developer in Cairo' });
    expect(readFacebook(FACEBOOK('/?__cft__[0]=abc'))[0].url).toBe(
      'https://www.facebook.com/search/posts/?q=We%20are%20hiring%20a%20Java%20developer%20in%20Cairo');
    expect(readFacebook(comment)).toEqual([]);
  });

  it('keeps the same Facebook post once when its link shows up later', () => {
    const [before] = readFacebook(FACEBOOK('/?__cft__[0]=abc'));
    const [after] = readFacebook(FACEBOOK('/groups/9/posts/55/'));
    expect(after.id).toBe(before.id);
    expect(after.url).toContain('/posts/55/');
  });

  it('reads Facebook posts by their text alone, and links photo posts to the photo', () => {
    const post = (t: string, a = '') => `<div><div><h3>Sara</h3>${a}<div data-ad-preview="message">${t}</div></div></div>`;
    const items = readFacebook(`<div role="main">${post('We are hiring a Java developer')}${post('Nurses wanted in Giza, apply now', '<a href="/photo/?fbid=77&set=a.1&__cft__=t">x</a>')}</div>`);
    expect(items.map((i) => i.text)).toEqual(['We are hiring a Java developer', 'Nurses wanted in Giza, apply now']);
    expect(items[1].url).toBe('https://www.facebook.com/photo/?fbid=77');
  });

  it('takes the title, poster and date from posts like the real ones', () => {
    const [group] = readFacebook(`<div aria-posinset="1"><h3><a href="/groups/1/">.Net Developers Egypt</a></h3>
      <div><span><a href="/ragi">Ragi Ragi</a></span><span> · </span><span><a href="/?__cft__=1">May 17</a></span><span> · </span></div>
      <div data-ad-rendering-role="story_message"><div dir="auto">Hiring Now: .NET Developers</div><div dir="auto">A fast-growing SaaS company in Egypt posted this 3 days ago… See more</div></div>
      <div>All reactions:</div><div>14</div><div>3 comments</div><div>Like</div><div>Comment</div></div>`);
    expect(group).toMatchObject({
      title: 'Hiring Now: .NET Developers', author: '.Net Developers Egypt', date: 'May 17',
      text: 'Hiring Now: .NET Developers\nA fast-growing SaaS company in Egypt posted this 3 days ago',
    });
    const [post] = readItems(page(`<main><div componentkey="expandedA"><h2>Feed post number 1</h2><p>Omar likes this</p><p>Ameen El-hoseiny • 1st</p>
      <p>Solutions Architect</p><p>9mo • </p><p data-testid="expandable-text-box">We are Hiring! Senior Full-Stack Developer at Orange 🚀<button>… more</button></p>
      <div><p>Senior Full Stack Engineer</p><p>Giza (Hybrid)</p><a>View job</a></div><button>Like</button></div></main>`), search('LINKEDIN', 'POST'), 'LINKEDIN', 'POST');
    expect(post).toMatchObject({
      title: 'We are Hiring! Senior Full-Stack Developer at Orange', author: 'Ameen El-hoseiny', date: '9mo',
      text: 'We are Hiring! Senior Full-Stack Developer at Orange 🚀\nSenior Full Stack Engineer\nGiza (Hybrid)',
    });
  });

  it('reads through the hidden words Facebook adds', () => {
    const junk = '<span>Facebook</span><div>Facebook</div>'.repeat(5);
    const [post] = readFacebook(`<span id="a">Shared with Public</span><span id="b">10 hours ago</span><div aria-posinset="1">${junk}
      <h4><a href="/rs">R S Info Technologies</a> · <span>Follow</span></h4><div>AI content</div><a href="/?__cft__=1"><span aria-labelledby="a b">x</span></a>
      <div data-ad-rendering-role="story_message"><div dir="auto">🚀 WE ARE HIRING! | R S Info Technologies</div><div dir="auto">Java Developer</div></div>
      <div>Comment as أحمد محمد</div>${junk}</div>`);
    expect(post).toMatchObject({
      author: 'R S Info Technologies', date: '10 hours ago', text: '🚀 WE ARE HIRING! | R S Info Technologies\nJava Developer',
    });
  });

  it('may press only "See more" in the words of a post', () => {
    const doc = page(`<div aria-posinset="1"><div role="button">See more</div><div data-ad-rendering-role="story_message">We are hiring
      <div role="button" id="ok">See more</div><a href="/x"><div role="button">See more</div></a><div role="button">Apply</div></div>
      <div role="button">Like</div><div role="article"><div dir="auto">A long comment about this job here <div role="button">See more</div></div></div></div>`);
    expect(moreButtons(doc, search('FACEBOOK', 'POST'), 'FACEBOOK').map((b) => b.id)).toEqual(['ok']);
    expect(moreButtons(doc, 'https://www.facebook.com/messages/t/1', 'FACEBOOK')).toEqual([]);
  });

  it('takes only job posts from the home page and group feeds', () => {
    const doc = page(`<div aria-posinset="1"><h4>Sara Ali</h4><div data-ad-preview="message">Our lovely weekend at the beach with the kids</div></div>
      <div aria-posinset="2"><h4>Rajani Reddy is feeling happy in Hyderabad, India .</h4><div data-ad-preview="message">We are hiring a Java developer<div role="button">See less</div></div></div>`);
    const ids = (u: string) => {
      const reply = collect(doc, u, 'FACEBOOK', 'POST', [], false);
      return reply.state === 'OK' && [reply.onPage, reply.items.map((i) => [i.author, i.place, i.text])];
    };
    const job = ['Rajani Reddy', 'Hyderabad, India', 'We are hiring a Java developer'];
    expect(ids('https://www.facebook.com/?sk=h_chr')).toEqual([2, [job]]);
    expect(ids('https://www.facebook.com/groups/feed/')).toEqual([2, [job]]);
    expect(ids('https://www.facebook.com/messages/t/1')).toEqual([0, []]);
  });

  it('reads the names of the groups on the user\'s list', () => {
    const doc = page(`<a href="/groups/feed/">Your feed</a><a href="/groups/12/">Java Jobs Egypt</a><a href="/groups/12/">View group</a>
      <a href="/groups/dev.eg/?ref=x">Developers<div>Last active 2 hours ago</div></a><a href="/groups/12/posts/5/">A post</a><a href="https://evil.example/groups/9/">Bad</a>`);
    expect(readGroups(doc, 'https://www.facebook.com/groups/joins/', 'FACEBOOK')).toEqual([{ id: '12', name: 'Java Jobs Egypt' }, { id: 'dev.eg', name: 'Developers' }]);
  });

  it('sees which groups only members can read', () => {
    const card = (id: number, about: string) => `<div><div><a href="/groups/${id}/">Jobs ${id}</a></div><div>${about}</div></div>`;
    const doc = page(card(1, 'Public · 20K members') + card(2, 'Private group · 5K members') + card(3, '3 posts a day'));
    expect(readGroups(doc, 'https://www.facebook.com/search/groups/?q=x', 'FACEBOOK').map((g) => g.closed ?? false)).toEqual([false, true, false]);
  });

  it('leaves a folded post for later', () => {
    const doc = page(`<div aria-posinset="1"><div data-ad-preview="message">We are hiring many people <div role="button">See more</div></div></div>
      <div aria-posinset="2"><div data-ad-preview="message">We are hiring a Java developer</div></div>`);
    const u = search('FACEBOOK', 'POST');
    const folded = postIds(doc, u, 'FACEBOOK', moreButtons(doc, u, 'FACEBOOK'));
    const reply = collect(doc, u, 'FACEBOOK', 'POST', [], false, folded);
    expect(reply.state === 'OK' && reply.items.map((i) => i.title)).toEqual(['We are hiring a Java developer']);
  });

  it('asks for the same job in other words on each post page', () => {
    const q = (n: number, location: string) => new URL(BOARDS.FACEBOOK.searchUrl({ term: 'Java developer', location, days: 90, page: n, itemType: 'POST' })).searchParams.get('q');
    expect([0, 1, 2, 3].map((n) => q(n, 'Cairo'))).toEqual([
      'hiring Java developer Cairo', 'Java developer job vacancy Cairo', 'مطلوب Java developer مصر', 'we are looking for Java developer Cairo']);
    expect(q(2, 'Berlin')).toBe('Java developer wanted Berlin');
  });

  it.each([
    ["<p>🚨 We're hiring!</p><p>#Java developer, Cairo</p>", "We're hiring! Java developer, Cairo"],
    ['<p>مطلوب</p><p>مطور جافا للعمل في القاهرة</p>', 'مطلوب: مطور جافا للعمل في القاهرة'],
  ])('makes a useful title from %s', (words, title) => {
    expect(readFacebook(`<div aria-posinset="1"><div data-ad-preview="message">${words}</div></div>`)[0].title).toBe(title);
  });

  it.each([
    ['Thursday, December 24 at 5:00 PM', 'December 24 at 5:00 PM'], ['Thursday at 3:00 PM', 'Thursday at 3:00 PM'], ['2 years ago', '2 years ago'], ['May17', 'May 17'],
    ['10hoursago', '10 hours ago'], ['3d', '3d'], ['Yesterday at 9:15 AM', 'Yesterday at 9:15 AM'], ['17 مايو ٢٠٢٥', '17 مايو 2025'], ['٥ س', '5 س'], ['17 May 2025', '17 May 2025'],
    ['Java Jobs', null], ['Monday Developers', null], ['7 Days Hotel', null], ['Shared with Public', null],
  ])('understands the date label %s', (label, date) => expect(slotDate(label)).toBe(date));

  it.each([
    ['its own link over a photo', '<a href="/photo/?fbid=5&set=a.1">p</a>', '<a href="/groups/9/posts/55/?__cft__=1">2d</a>', 'https://www.facebook.com/groups/9/posts/55/'],
    ['the address inside a comment link', '', '<a href="/groups/9/posts/56/?comment_id=7">1h</a>', 'https://www.facebook.com/groups/9/posts/56/'],
    ['the post a photo belongs to', '<a href="/photo/?fbid=5&set=pcb.57&idorvanity=9">p</a>', '', 'https://www.facebook.com/groups/9/posts/57/'],
    ['the photo when there is nothing better', '<a href="/photo/?fbid=5&set=a.1">p</a>', '', 'https://www.facebook.com/photo/?fbid=5'],
    ['a search, not a post named in the text', '', '', 'https://www.facebook.com/search/posts/?q='],
  ])('links to %s', (_name, before, after, link) => {
    const [item] = readFacebook(`<div aria-posinset="1"><h4>Sara Ali</h4>${before}
      <div data-ad-preview="message">We are hiring a Java developer, see <a href="/groups/1/posts/99/">this</a></div>${after}</div>`);
    expect(item.url.startsWith(link)).toBe(true);
  });

  it('points only at dates of posts that show no link', () => {
    const doc = page(`<div aria-posinset="1"><h4><a href="/sara">Sara</a></h4><a id="date" href="/?__cft__=1">2d</a><div data-ad-preview="message">We are hiring a Java developer <a href="/">x</a></div></div>
      <div aria-posinset="2"><h4><a href="/">Ali</a></h4><a href="/groups/9/posts/55/">2d</a><div data-ad-preview="message">We are hiring a nurse in Cairo</div></div>`);
    expect(dateLinks(doc, search('FACEBOOK', 'POST'), 'FACEBOOK').map((a) => a.id)).toEqual(['date']);
    expect(dateLinks(doc, 'https://www.facebook.com/messages/', 'FACEBOOK')).toEqual([]);
  });

  it('takes the date of the post, not of a comment', () => {
    const post = (label: string) => `<span id="l">${label}</span><div aria-posinset="1"><h4>Sara Ali</h4><a href="/?__cft__=1"><span aria-labelledby="l"></span></a>
      <div data-ad-preview="message">We are hiring a Java developer</div><div role="article"><a href="#" aria-label="2 days ago">2d</a></div></div>`;
    expect(readFacebook(post('Thursday, December 24 at 5:00 PM'))[0].date).toBe('December 24 at 5:00 PM');
    expect(readFacebook(post(''))[0].date).toBeNull();
  });

  it('reads a date that Facebook draws', () => {
    const drawn = `<svg><text id="t1">May 17</text></svg><div aria-posinset="1"><h3>Sara Ali</h3><a href="/?x"><svg><use xlink:href="#t1"></use></svg></a>
      <div data-ad-preview="message">We are hiring a Java developer</div></div>`;
    expect(readFacebook(drawn)[0].date).toBe('May 17');
  });

  it('says when the window is not on a search page', () => {
    expect(collect(page('<p>Home</p>'), 'https://www.facebook.com/watch/', 'FACEBOOK', 'POST', [], false)).toMatchObject({ onPage: 0, otherPage: true });
    expect(collect(page('<p>Results</p>'), search('FACEBOOK', 'POST'), 'FACEBOOK', 'POST', [], false)).toMatchObject({ onPage: 0, otherPage: false });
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
