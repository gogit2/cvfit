/**
 * Does a post offer one of the typed job titles? Plain rules in the browser: no AI, nothing is sent anywhere.
 * Post searches on social sites return a lot that only looks related.
 */
export interface TitleMatch {
  /** TITLE: the post names the job. TEXT: it only mentions the same skill and kind of job. */
  where: 'TITLE' | 'TEXT';
  /** The line that names the job. */
  line: string | null;
}

const ROLE = 'developer';
const SAME: Record<string, string> = Object.fromEntries(
  (
    [
      [ROLE, 'dev engineer programmer coder مطور مطورين مبرمج مبرمجين مهندس مهندسين'],
      ['java', 'جافا'],
      ['python', 'بايثون'],
      ['accountant', 'محاسب محاسبين'],
      ['nurse', 'ممرض ممرضة ممرضين'],
      ['teacher', 'مدرس مدرسة مدرسين معلم'],
      ['driver', 'سائق سائقين'],
    ] as const
  ).flatMap(([to, from]) => from.split(' ').map((w) => [w, to])),
);
/** Words that don't change which job it is. */
const LEVEL = new Set('senior sr junior jr mid level lead principal staff experienced fresh remote a an the of in for'.split(' '));

/** Tools, not jobs. */
const SKILLS = new Set(
  'java spring boot springboot hibernate kotlin python django flask fastapi react angular vue next node express php laravel wordpress dotnet csharp cplusplus go golang ruby rail scala rust javascript typescript html css sql mysql postgresql oracle mongodb redis kafka docker kubernete aws azure gcp devop flutter dart swift ios android selenium microservice'.split(' '),
);

const HIRING =
  /hiring|\bhire\b|vacanc|looking for|seeking|\bjoin (?:our|us|the)\b|\bapply|\bcvs?\b|resume|\bjobs?\b|\bopenings?\b|open (?:position|role)|\bpositions?\b|recruit|wanted|needed|\bneeds?\b|opportunit|مطلوب|توظيف|وظائف|وظيفة|تعيين|للتقديم|التقديم|سيرتك|السيرة/i;
const NOT_AN_OFFER = [
  // Companies selling developers.
  /(?<!\b(?:to|will|we|and|are|'ll)\s)\bhire (?:[\w.+#-]+ ){0,4}(?:developers|engineers|programmers|talent)\b/i,
  /staff augmentation|free quote|our services include/i,
  // People looking for work.
  /\b(?:i am|i'm|i’m|im)\b[^.!?\n]{0,80}\b(?:looking for|seeking|open to)\b|#?open\s?to\s?work\b|(?:أبحث|ابحث) عن/i,
  // Small paid projects.
  /\bfixed[- ]price\b|\bfreelance (?:project|task|gig)\b|\bproject budget\b|\bbudget:\s*[$€£\d]/i,
  // Courses.
  /\benrol+ (?:now|today)\b|\bbootcamp\b|كورس|دورة تدريبية/i,
];

function words(text: string): string[] {
  return text
    .normalize('NFKC')
    .replace(/#([\p{L}\p{N}_]+)/gu, (_all, tag: string) => ` ${tag} ${tag.replace(/([a-z])([A-Z][a-z])/g, '$1 $2').replace(/_/g, ' ')} `)
    .replace(/\b(java|type)\s?script\b/gi, ' $1script ')
    .replace(/\b(node|react|vue|next|angular)[. ]?js\b/gi, ' $1 ')
    .replace(/\basp\s?\.\s?net\b|(?<![\w.])\.net\b|\bdot\s?net\b/gi, ' dotnet ')
    .replace(/\bc#/gi, ' csharp ')
    .replace(/\bc\+\+/gi, ' cplusplus ')
    .replace(/\b(full|front|back)[- ]?(stack|end)\b/gi, ' $1$2 ')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((w) => (/^[a-z]{4,}[^s]s$/.test(w) ? w.slice(0, -1) : w))
    .map((w) => (Object.hasOwn(SAME, w) ? SAME[w] : w));
}

interface Term {
  /** What makes this job different: "java" in "Senior Java developer". */
  core: string[];
  role: boolean;
}

function parse(term: string): Term {
  const all = words(term);
  const useful = all.filter((w) => !LEVEL.has(w));
  const core = useful.filter((w) => w !== ROLE);
  // "Java Spring Boot" alone is a skill: the post must still want someone for it.
  return core.length ? { core, role: useful.includes(ROLE) || core.every((w) => SKILLS.has(w)) } : { core: useful.length ? useful : all, role: false };
}

/** "Java developer", "Java Spring Boot engineer", "Developer (Java)"; not ".NET developer who knows Java". */
function names(line: string[], { core, role }: Term): boolean {
  const has = (part: string[]) => core.every((c) => part.includes(c));
  if (!role) return line.some((_, i) => has(line.slice(i, i + core.length + 1)));
  return line.some((w, i) => w === ROLE && (has(line.slice(Math.max(0, i - core.length - 2), i)) || has(line.slice(i + 1, i + 1 + core.length))));
}

export function matchTitle(text: string, terms: readonly string[]): TitleMatch | null {
  const plain = text.normalize('NFKC');
  if (!HIRING.test(plain) || NOT_AN_OFFER.some((re) => re.test(plain))) return null;
  const lines = text.split('\n').map((line) => ({ line, words: words(line) }));
  const parsed = terms.map(parse).filter((t) => t.core.length > 0);
  for (const term of parsed) {
    const hits = lines.filter((l) => names(l.words, term));
    // A line of hashtags names the job but makes a poor title.
    const best = hits.find((l) => (l.line.match(/#/g) ?? []).length < 3);
    if (hits.length) return { where: 'TITLE', line: best?.line.trim() ?? null };
  }
  const all = new Set(lines.flatMap((l) => l.words));
  return parsed.some((t) => t.core.every((c) => all.has(c)) && (!t.role || all.has(ROLE))) ? { where: 'TEXT', line: null } : null;
}
