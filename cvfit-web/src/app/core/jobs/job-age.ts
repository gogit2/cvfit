/** Jobs older than this are never searched for. */
export const MAX_DAYS = 90;
/** Date ranges the user can choose, in days. */
export const DATE_RANGES: readonly { days: number; label: string }[] = [
  { days: 1, label: 'Last 24 hours' },
  { days: 3, label: 'Last 3 days' },
  { days: 7, label: 'Last week' },
  { days: 14, label: 'Last 2 weeks' },
  { days: 30, label: 'Last month' },
  { days: MAX_DAYS, label: 'Last 3 months' },
];

const DAY_MS = 86_400_000;
const NOW = /\b(?:just now|just posted|today|now)\b|اليوم|الآن/i;
const YESTERDAY = /\byesterday\b|أمس|امس/i;
/** Days per unit. Order matters: "mo" before "m". */
const UNITS: readonly [RegExp, number][] = [
  [/^(?:mo|mos|months?|شهر|شهور|أشهر|اشهر|شهرين)$/i, 30],
  [/^(?:s|secs?|seconds?|m|mins?|minutes?|h|hrs?|hours?|س|د|ثانية|ثوان|ثواني|دقيقة|دقائق|دقيقتين|ساعة|ساعات|ساعتين)$/i, 0],
  [/^(?:d|days?|ي|يوم|يوما|يومًا|أيام|ايام|يومين)$/i, 1],
  [/^(?:w|wks?|weeks?|أسبوع|اسبوع|أسابيع|اسابيع|أسبوعين|اسبوعين)$/i, 7],
  [/^(?:y|yrs?|years?|سنة|سنوات|سنتين|عام|عامين)$/i, 365],
];
const AR_MONTHS: readonly [string, string][] = [
  ['يناير', 'Jan'], ['فبراير', 'Feb'], ['مارس', 'Mar'], ['أبريل', 'Apr'], ['ابريل', 'Apr'], ['إبريل', 'Apr'], ['مايو', 'May'], ['يونيو', 'Jun'], ['يوليو', 'Jul'],
  ['أغسطس', 'Aug'], ['اغسطس', 'Aug'], ['سبتمبر', 'Sep'], ['أكتوبر', 'Oct'], ['اكتوبر', 'Oct'], ['نوفمبر', 'Nov'], ['ديسمبر', 'Dec'],
];
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const daysIn = (unit: string) => UNITS.find(([re]) => re.test(unit))?.[1];

/**
 * How many days ago a board says a job was posted, or null when the text has no date we understand.
 * Rounded in the job's favour: "1 week ago" is 7 even if it was 10 days.
 */
export function ageInDays(date: string | null, now = new Date()): number | null {
  // Arabic digits, and marks that some boards put between words.
  const text = (date ?? '')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u200e\u200f\u00a0]/g, ' ')
    .replace(new RegExp(AR_MONTHS.map((m) => m[0]).join('|')), (m) => AR_MONTHS.find(([ar]) => ar === m)![1])
    .trim();
  if (!text) return null;

  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|[T ])/);
  if (iso) return daysBetween(new Date(+iso[1], +iso[2] - 1, +iso[3]), now);

  const relative = text.match(/(\d+)\s*(\+)?\s*(\p{L}+)/u);
  const unit = relative ? daysIn(relative[3]) : undefined;
  // "30+ days ago" means more than 30.
  if (relative && unit !== undefined) return +relative[1] * unit + (relative[2] ? 1 : 0);

  const word = text.match(/(?:\ban?\s+|منذ\s+|قبل\s+)(\p{L}+)/iu)?.[1];
  const single = word ? daysIn(word) : undefined;
  if (word && single !== undefined) return /ين$/.test(word) ? single * 2 : single;
  if (NOW.test(text)) return 0;
  if (YESTERDAY.test(text)) return 1;
  const weekday = text.match(/^(?:last\s+)?(sun|mon|tue|wed|thu|fri|sat)[a-z]*(?=$|,?\s+(?:at\s+)?\d{1,2}:)/i)?.[1];
  if (weekday) return (now.getDay() - WEEKDAYS.indexOf(weekday.toLowerCase()) + 7) % 7 || 7;
  return monthName(text, now);
}

/** "December 20 at 5:00 PM", "20 Dec 2026". Without a year it is this year. */
function monthName(text: string, now: Date): number | null {
  const m = text.match(/\b(\d{1,2})\s+([a-z]{3,9})\.?(?:,?\s+(\d{4}))?/i) ?? null;
  const n = text.match(/\b([a-z]{3,9})\.?\s+(\d{1,2})(?!\d)(?:,?\s+(\d{4}))?/i) ?? null;
  for (const [day, name, year] of [m && [m[1], m[2], m[3]], n && [n[2], n[1], n[3]]].filter((x) => !!x)) {
    const month = MONTHS.indexOf(name.slice(0, 3).toLowerCase());
    if (month < 0 || +day < 1 || +day > 31) continue;
    const then = new Date(year ? +year : now.getFullYear(), month, +day);
    // Not here yet this year: last year, or no posting date at all. Too unsure to rule a job out.
    if (!year && daysBetween(then, now) < 0) return null;
    return daysBetween(then, now);
  }
  return null;
}
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function daysBetween(then: Date, now: Date): number {
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((day(now) - day(then)) / DAY_MS);
}

/** Only a date we can read rules a job out; jobs without one are kept. */
export function isTooOld(date: string | null, days: number, now = new Date()): boolean {
  if (days === 0) return false;
  const age = ageInDays(date, now);
  return age !== null && age > days;
}
