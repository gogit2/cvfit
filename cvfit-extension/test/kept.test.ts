import { describe, expect, it } from 'vitest';
import { Kept } from '../src/boards/kept';
import { FoundItem } from '../src/types';

const post = (id: string, date: string | null = '1h', text = id): FoundItem => ({ id, type: 'POST', title: id, company: null, place: null, date, text, url: 'https://x', full: false });
const ids = (list: FoundItem[]) => list.map((i) => i.id);
const none = new Set<string>();

describe('Kept', () => {
  it('keeps posts that the page removed while scrolling, and hands them over in parts', () => {
    const k = new Kept();
    k.open('https://f/search?q=a');
    k.add([post('a'), post('b')], none);
    k.add([post('c')], none);
    expect(ids(k.take(2))).toEqual(['a', 'b']);
    k.open('https://f/search?q=a#top');
    expect(ids(k.take(2))).toEqual(['c']);
  });

  it('sends a post once more when its date loads late, and only then', () => {
    const k = new Kept();
    k.add([post('a', null)], none);
    k.take(5);
    expect(k.known(['a', 'b'])).toEqual(['b']);
    k.add([post('a', null)], new Set(['a']));
    expect(k.size).toBe(0);
    k.add([post('a', '2d')], new Set(['a']));
    expect(k.take(5)[0].date).toBe('2d');
    expect(k.known(['a'])).toEqual(['a']);
  });

  it('sends a post once more when its own link appears, and keeps the date', () => {
    const k = new Kept();
    k.add([{ ...post('a', '1h'), url: 'https://www.facebook.com/search/posts/?q=a' }], none);
    k.take(5);
    k.add([post('a', null)], new Set(['a']));
    expect(k.take(5)).toMatchObject([{ date: '1h', url: 'https://x' }]);
  });

  it('starts empty on another search', () => {
    const k = new Kept();
    k.open('https://f/search?q=a');
    k.add([post('a')], none);
    k.open('https://f/search?q=b');
    expect(k.size).toBe(0);
  });
});
