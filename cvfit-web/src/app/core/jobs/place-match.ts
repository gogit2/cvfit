/**
 * Is a post about a job in the country the user asked for? Boards mix in posts from everywhere.
 * Plain rules in the browser: no AI, nothing is sent anywhere.
 */
export type PlaceMatch = 'HERE' | 'UNKNOWN' | 'ELSEWHERE';

/** Names and big cities; `cue` holds signs such as a phone code or a currency, where capitals matter. */
const COUNTRIES: Record<string, { names: string; cue?: RegExp }> = {
  EG: {
    names:
      'egypt|egyptian|cairo|giza|alexandria|new capital|nasr city|maadi|heliopolis|zamalek|mohandessin|dokki|6th of october|smart village|tagamo[ua]?|mansoura|tanta|assiut|asyut|ismailia|port said|10th of ramadan|مصر|مصرية|مصري|القاهرة|قاهرة|القاهره|جيزة|الجيزة|الاسكندرية|الإسكندرية|اسكندرية|مدينة نصر|التجمع|تجمع|المعادي|معادي|أكتوبر|اكتوبر|المنصورة|طنطا|العاصمة الإدارية',
    cue: /\bEGP\b|\bL\.E\b|\+20[\s-]?1|(?<!\d)01[0125]\d{8}(?!\d)|\.eg\b|جنيه/,
  },
  SA: { names: 'saudi arabia|saudi|riyadh|jeddah|dammam|khobar|neom|السعودية|الرياض|جدة|الدمام|الخبر', cue: /\bKSA\b|\bSAR\b|\+966/ },
  AE: { names: 'united arab emirates|dubai|abu dhabi|sharjah|ajman|الإمارات|الامارات|دبي|أبو ظبي|ابوظبي|الشارقة', cue: /\bUAE\b|\bAED\b|\+971/ },
  QA: { names: 'qatar|doha|قطر|الدوحة', cue: /\bQAR\b|\+974/ },
  KW: { names: 'kuwait|الكويت', cue: /\bKWD\b|\+965/ },
  BH: { names: 'bahrain|manama|البحرين|المنامة', cue: /\bBHD\b|\+973/ },
  OM: { names: 'oman|muscat|سلطنة عمان|مسقط', cue: /\bOMR\b|\+968/ },
  JO: { names: 'amman|hashemite kingdom|الأردن|الاردن', cue: /\bJordan\b(?! [A-Z][a-z])|\bJOD\b|\+962/ },
  LB: { names: 'lebanon|beirut|لبنان|بيروت', cue: /\+961/ },
  IL: { names: 'israel|tel aviv|haifa|jerusalem|herzliya|be\'?er sheva|petah tikva|ramat gan', cue: /[\u05d0-\u05ea]{2}|₪|\+972/ },
  RU: { names: 'russia|moscow', cue: /[а-яё]{3}/i },
  TH: { names: 'thailand|bangkok', cue: /[\u0e00-\u0e7f]{3}/ },
  CN: { names: 'china|shanghai|beijing|shenzhen|hong kong|taiwan|taipei', cue: /[\u4e00-\u9fff]{3}/ },
  JP: { names: 'japan|tokyo|osaka', cue: /[\u3040-\u30ff]{2}/ },
  KR: { names: 'south korea|seoul', cue: /[\uac00-\ud7a3]{2}/ },
  IQ: { names: 'iraq|baghdad|erbil|العراق|بغداد', cue: /\+964/ },
  MA: { names: 'morocco|casablanca|rabat|المغرب|الدار البيضاء', cue: /\+212/ },
  TN: { names: 'tunisia|تونس', cue: /\+216/ },
  DZ: { names: 'algeria|algiers|الجزائر', cue: /\+213/ },
  LY: { names: 'libya|benghazi|ليبيا|بنغازي', cue: /\+218/ },
  SD: { names: 'sudan|khartoum|السودان|الخرطوم', cue: /\+249/ },
  IN: {
    names:
      'india|bengaluru|bangalore|hyderabad|pune|mumbai|navi mumbai|chennai|noida|gurgaon|gurugram|new delhi|delhi|delhi ncr|kolkata|ahmedabad|kochi|coimbatore|indore|jaipur|chandigarh|mohali|trivandrum|thiruvananthapuram|visakhapatnam|vizag|vijayawada|nagpur|lucknow|bhubaneswar|karnataka|maharashtra|telangana|tamil nadu|kerala|andhra pradesh|gujarat',
    cue: /[\u0900-\u0d7f]{3}|₹|\bLPA\b|\blakhs?\b|\bCTC\b|\bINR\b|\bB\.?Tech\b|\+91[\s-]?\d/,
  },
  PK: { names: 'pakistan|karachi|lahore|islamabad|rawalpindi|faisalabad|peshawar', cue: /\bPKR\b|\+92/ },
  BD: { names: 'bangladesh|dhaka|chittagong', cue: /\bBDT\b|\+880/ },
  LK: { names: 'sri lanka|colombo', cue: /\bLKR\b|\+94/ },
  NP: { names: 'nepal|kathmandu', cue: /\+977/ },
  PH: { names: 'philippines|manila|makati|quezon city|cebu|taguig|pasig', cue: /₱|\bPHP \d|\+63/ },
  MY: { names: 'malaysia|kuala lumpur|selangor|penang|cyberjaya', cue: /\bMYR\b|\+60/ },
  SG: { names: 'singapore', cue: /\bSGD\b|\+65/ },
  ID: { names: 'indonesia|jakarta|surabaya|bandung', cue: /\bIDR\b|\+62/ },
  VN: { names: 'vietnam|hanoi|ho chi minh', cue: /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệ]|\+84/i },
  US: {
    names:
      'united states|california|texas|florida|new york|new jersey|virginia|illinois|ohio|pennsylvania|north carolina|massachusetts|michigan|arizona|colorado|minnesota|maryland|san francisco|san ramon|san jose|los angeles|san diego|seattle|chicago|boston|dallas|austin|houston|atlanta|charlotte|phoenix|denver',
    cue: /\bUSA\b|\bU\.S\.|\((?:US|Remote,? US)\)|\bUS (?:citizens?|based|only|remote)\b|\bUS[- ]based\b|\bH-?1B\b|\bGreen Card\b|\bC2C\b|\bW2\b|, (?:CA|TX|NY|NJ|FL|GA|NC|VA|IL|OH|PA|WA|MA|MI|AZ|CO)\b/,
  },
  CA: { names: 'canada|toronto|vancouver|ontario|montreal|calgary|كندا', cue: /\bCAD\b/ },
  UK: { names: 'united kingdom|england|scotland|london|manchester|leeds|بريطانيا', cue: /\bUK\b|\bGBP\b|\+44/ },
  DE: { names: 'germany|berlin|munich|frankfurt|hamburg|ألمانيا', cue: /\+49/ },
  NL: { names: 'netherlands|amsterdam|rotterdam|هولندا', cue: /\+31/ },
  FR: { names: 'france|paris|lyon|فرنسا', cue: /\+33/ },
  ES: { names: 'spain|madrid|barcelona', cue: /\+34/ },
  PT: { names: 'portugal|lisbon|porto', cue: /\+351/ },
  PL: { names: 'poland|warsaw|krakow|wroclaw', cue: /\bPLN\b|\+48/ },
  RO: { names: 'romania|bucharest|cluj', cue: /\+40/ },
  IE: { names: 'ireland|dublin', cue: /\+353/ },
  TR: { names: 'türkiye|istanbul|ankara|تركيا|اسطنبول', cue: /\bTurkey\b|\+90/ },
  AU: { names: 'australia|sydney|melbourne|brisbane', cue: /\bAUD\b|\+61/ },
  ZA: { names: 'south africa|johannesburg|cape town|pretoria|durban|gauteng', cue: /\+27/ },
  NG: { names: 'nigeria|lagos|abuja', cue: /₦|\bNGN\b|\+234/ },
  KE: { names: 'kenya|nairobi', cue: /\bKES\b|\+254/ },
  GH: { names: 'ghana|accra', cue: /\+233/ },
  BR: { names: 'brazil|são paulo|sao paulo', cue: /\+55/ },
  MX: { names: 'mexico|guadalajara', cue: /\+52/ },
};

/** Arabic joins "and", "in" and "for" to the next word. */
const named = (names: string): RegExp => new RegExp(`(?<![\\p{L}\\p{N}])[وبلف]{0,2}(?:${names})(?![\\p{L}\\p{N}])`, 'iu');
const RULES = Object.entries(COUNTRIES).map(([code, c]) => ({ code, name: named(c.names), cue: c.cue }));

const ANYWHERE = /remote|worldwide|anywhere|عن بعد|عن بُعد/i;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function countriesIn(text: string): Set<string> {
  return new Set(RULES.filter((r) => r.name.test(text) || r.cue?.test(text)).map((r) => r.code));
}

/** Clearest signs first: the words of the post, then its hashtags, then who posted it. */
export function matchPlace(post: { text: string; author?: string | null; place?: string | null; group?: string | null }, location: string): PlaceMatch {
  const wanted = countriesIn(location);
  const parts = location.split(/[,،/]/).map((p) => p.trim()).filter((p) => p && !ANYWHERE.test(p));
  if (parts.length === 0) return 'HERE';
  // A country that is not on our list is looked for by its own name.
  const own = wanted.size ? null : named(parts.map(escape).join('|'));
  const text = post.text.normalize('NFKC');
  const tag = /#[\p{L}\p{N}_]+/gu;
  const tags = (text.match(tag) ?? []).map((t) => t.slice(1).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' '));
  // "#JobsInCairo", but also "#cairojobs".
  const loose = tags.map((t) => t.replace(/(?:^|\s)?(?:jobs?|careers?|hiring|وظائف)(?:in)?(?=\S)|(?<=\S)(?:jobs?|careers?|hiring)$/gi, ' '));
  for (const part of [text.replace(tag, ' '), [...tags, ...loose].join('\n'), [post.author, post.place, post.group].filter(Boolean).join('\n')]) {
    const found = countriesIn(part);
    if (own ? own.test(part) : [...wanted].some((c) => found.has(c))) return 'HERE';
    if (found.size) return 'ELSEWHERE';
  }
  return 'UNKNOWN';
}
