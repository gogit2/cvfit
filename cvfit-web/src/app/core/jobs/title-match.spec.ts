import { matchTitle } from './title-match';

const JAVA = ['Senior Java developer'];
const where = (text: string, terms = JAVA) => matchTitle(text, terms)?.where ?? null;

describe('matchTitle', () => {
  it.each([
    "We're hiring a Java Developer in Cairo", 'Hiring: Java Spring Boot Engineers', 'Vacancy: Software Developer (Java)', '𝗛𝗶𝗿𝗶𝗻𝗴 𝗝𝗮𝘃𝗮 𝗗𝗲𝘃𝗲𝗹𝗼𝗽𝗲𝗿',
    'Join our team!\n#JavaDeveloper', 'مطلوب مطور جافا للعمل في القاهرة', 'We want to hire 3 Java developers', 'Looking for a new opportunity? We are hiring a Java developer',
  ])('finds the job in: %s', (text) => expect(where(text)).toBe('TITLE'));

  it.each([
    'Hiring | AI Engineer (Entry Level)', 'Raya Auto is hiring Full-Stack Developer (React / Laravel / Flutter)', 'Hiring JavaScript developers', 'Hiring Java Script developer',
    'IT opportunities | Cairo or Giza\nWe are recruiting\nFull Stack Software Engineer (CU-IT-01)', 'Qualidev is Hiring | IT Solutions Specialist', 'للتعيين بشركة سامكو الوطنية للتشييد',
    'Hire Java developers, monthly or project based', "I'm a Java developer looking for a job", 'Java developer bootcamp, apply now', '5 tips for every Java developer',
  ])('leaves out: %s', (text) => expect(where(text)).toBeNull());

  it('tells a mention from the job itself', () => {
    expect(where('Hiring a .NET developer who also knows Java')).toBe('TEXT');
    expect(where('We need a software engineer\nRequirements: Java, SQL')).toBe('TEXT');
  });

  it('gives the line that names the job, for any of the titles', () => {
    const text = 'APPLICATION CLOSING TODAY!\nOpen roles:\n- Full Stack Software Engineer (CU-IT-01)\n- Accountant';
    expect(matchTitle(text, ['Nurse', 'Full-stack engineer'])).toEqual({ where: 'TITLE', line: '- Full Stack Software Engineer (CU-IT-01)' });
    expect(where(text, ['Junior accountants'])).toBe('TITLE');
  });

  it('knows the usual spellings', () => {
    expect(where('Hiring ASP.NET Developers', ['.NET developer'])).toBe('TITLE');
    expect(where('Hiring NodeJS dev', ['Node.js developer'])).toBe('TITLE');
    expect(where('Hiring C# developer', ['C++ developer'])).toBeNull();
    expect(where('Hiring nurses, see www.example.net developer page', ['.NET developer'])).toBeNull();
    expect(where('Sales Manager needed', ['sales manager'])).toBe('TITLE');
  });

  it('does not use a line of hashtags as the title', () => {
    expect(matchTitle('Hiring now\n#JavaDeveloper #Backend #Cairo', JAVA)).toEqual({ where: 'TITLE', line: null });
  });

  it('wants a job when only skills are typed', () => {
    const skills = ['Java Spring Boot'];
    expect(where('Hiring: Back End Developer (Java + Spring Boot + Angular)', skills)).toBe('TITLE');
    expect(where('Freelance Jobs\nBuild a RAG AI Application with Java Spring Boot', skills)).toBeNull();
    expect(where('Junior backend developer wanted\nJava, Spring Boot, Go, Python, SQL, Kafka', skills)).toBe('TEXT');
  });
});
