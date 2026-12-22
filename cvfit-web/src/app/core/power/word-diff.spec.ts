import { wordDiff } from './word-diff';

const join = (parts: ReturnType<typeof wordDiff>, kinds: string[]) =>
  parts.filter((p) => kinds.includes(p.kind)).map((p) => p.text).join('');

describe('wordDiff', () => {
  it('marks added and removed words and rebuilds both sides', () => {
    const before = 'Improved API response times by caching reference data.';
    const after = 'Improved API response times for payment services by caching reference data.';
    const parts = wordDiff(before, after);
    expect(parts.filter((p) => p.kind === 'added').map((p) => p.text.trim())).toEqual(['for payment services']);
    expect(parts.some((p) => p.kind === 'removed')).toBe(false);
    expect(join(parts, ['same', 'added'])).toBe(after);
    expect(join(parts, ['same', 'removed'])).toBe(before);
  });

  it('handles replacements and Arabic text', () => {
    const before = 'طورت خدمات لمعالجة المدفوعات';
    const after = 'طورت خدمات خلفية لمعالجة المدفوعات';
    const parts = wordDiff(before, after);
    expect(parts.find((p) => p.kind === 'added')?.text.trim()).toBe('خلفية');
    expect(join(parts, ['same', 'added'])).toBe(after);
  });

  it('handles empty sides', () => {
    expect(wordDiff('', 'new text')).toEqual([{ kind: 'added', text: 'new text' }]);
    expect(wordDiff('old', '')).toEqual([{ kind: 'removed', text: 'old' }]);
  });
});
