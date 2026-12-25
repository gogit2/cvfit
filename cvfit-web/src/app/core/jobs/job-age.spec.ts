import { ageInDays, isTooOld } from './job-age';

const now = new Date(2026, 11, 25, 12);

describe('ageInDays', () => {
  it.each<[string | null, number | null]>([
    ['Just posted', 0], ['Today', 0], ['5 hours ago', 0], ['30 minutes ago', 0], ['5h', 0], ['12m', 0],
    ['yesterday', 1], ['a day ago', 1], ['1 day ago', 1], ['3 days ago', 3], ['Posted 3 days ago', 3], ['3d •', 3],
    ['30+ days ago', 31], ['1 week ago', 7], ['2w', 14], ['a month ago', 30], ['2mo', 60], ['1yr', 365],
    ['منذ يومين', 2], ['منذ يوم', 1], ['منذ ٣ أيام', 3], ['منذ 5 ساعات', 0], ['منذ أسبوع', 7], ['منذ أسبوعين', 14], ['منذ شهر', 30], ['أمس', 1], ['اليوم', 0],
    ['2026-12-20', 5], ['2026-12-24T22:00:00Z', 1], ['20 Dec 2026', 5], ['December 20 at 5:00 PM', 5], ['Dec 30', null],
    [null, null], ['', null], ['Full time', null], ['5 openings', null], ['Actively hiring', null],
  ])('%s is %s days', (text, days) => expect(ageInDays(text, now)).toBe(days));
});

describe('isTooOld', () => {
  it('rules out only jobs with a known date outside the range', () => {
    expect(isTooOld('3 days ago', 3, now)).toBe(false);
    expect(isTooOld('4 days ago', 3, now)).toBe(true);
    expect(isTooOld('30+ days ago', 30, now)).toBe(true);
    expect(isTooOld(null, 1, now)).toBe(false);
    expect(isTooOld('2 years ago', 0, now)).toBe(false);
  });

  it('reads the labels Facebook uses', () => {
    const now = new Date(2026, 11, 26); // a Saturday
    const ages = ['December 24 at 5:00 PM', 'Thursday at 3:00 PM', '2 years ago', '17 مايو 2026', '5 س', 'Yesterday at 9:15 AM'].map((d) => ageInDays(d, now));
    expect(ages).toEqual([2, 2, 730, 223, 0, 1]);
  });
});
