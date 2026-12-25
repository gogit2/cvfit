import { matchPlace } from './place-match';

const at = (text: string, location = 'Egypt', author: string | null = null, place: string | null = null) => matchPlace({ text, author, place }, location);

describe('matchPlace', () => {
  it.each([
    'Hiring: Junior Java Developer at Masaref-BSC (HQ - New Cairo | Hybrid)', 'مطلوب مطور جافا للعمل بالقاهرة', 'Java developer, salary 30,000 EGP', 'Send your CV on WhatsApp 01012345678',
    'Java Developer\n#JobsInCairo', 'Java Developer\n#egyptjobs', 'Our client is in Germany. You work from Egypt.', '𝗝𝗮𝘃𝗮 𝗶𝗻 𝗖𝗮𝗶𝗿𝗼',
  ])('is in Egypt: %s', (text) => expect(at(text)).toBe('HERE'));

  it.each([
    'Hiring* for JAVA Developer (PAN India, India)*', 'JAVA FULL STACK DEVELOPERS | BENGALURU\n₹18–25 LPA', 'Vertogic Inc\nSan Ramon, California\n#JobsUnitedStates',
    'Java Developer, CTC 12, apply now', 'Java developer in Dubai', 'مطلوب مطور جافا في الرياض', 'Java Developer in Pune\n#egypt #india #usa', 'Java Developer, W2 only', 'Junior backend developer, beer7, il\nmorphisec\nBeer Sheva', 'Java Developer דרוש מפתח',
  ])('is elsewhere: %s', (text) => expect(at(text)).toBe('ELSEWHERE'));

  it('uses who posted it when the words say nothing', () => {
    expect(at('Java Developer', 'Egypt', 'Myjobmag South Africa')).toBe('ELSEWHERE');
    expect(at('Java Developer', 'Egypt', 'Rajani Reddy', 'Hyderabad, India')).toBe('ELSEWHERE');
    expect(at('Java Developer', 'Egypt', '.Net Developers Egypt')).toBe('HERE');
    expect(at('Java Developer', 'Egypt', 'משרות סטודנטים')).toBe('ELSEWHERE');
    expect(matchPlace({ text: 'Java Developer', author: 'Sara Ali', group: 'IT Jobs Cairo' }, 'Egypt')).toBe('HERE');
  });

  it('does not guess', () => {
    expect(at('WE ARE HIRING – JAVA DEVELOPER! Join us, contact us now')).toBe('UNKNOWN');
    expect(at('JOIN US! Work with Michael Jordan Smith. نعمل مع مصرف كبير')).toBe('UNKNOWN');
  });

  it('works for cities, several places, other countries and no place', () => {
    expect(at('Java in Giza', 'Cairo')).toBe('HERE');
    expect(at('Java in Dubai', 'Egypt, UAE')).toBe('HERE');
    expect(at('Java in Addis Ababa, Ethiopia', 'Ethiopia')).toBe('HERE');
    expect(at('Java in India', 'Ethiopia')).toBe('ELSEWHERE');
    expect(at('Java in India', '')).toBe('HERE');
    expect(at('Java in India', 'Remote')).toBe('HERE');
  });
});
