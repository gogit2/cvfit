import { describe, expect, it } from 'vitest';
import { parseRequest } from '../src/bridge/messages';

const open = {
  type: 'OPEN', sessionId: 's1', board: 'WUZZUF', itemType: 'AD', mode: 'INCOGNITO', minutes: 5, automatic: true,
  terms: ['java'], location: '', days: 7,
};

describe('parseRequest', () => {
  it('accepts known messages and drops extra fields', () => {
    expect(parseRequest({ ...open, script: 'x' })).toEqual(open);
    expect(parseRequest({ type: 'STEP', sessionId: 's1', step: { type: 'SEARCH', termIndex: 1, url: 'x' } })).toEqual({
      type: 'STEP', sessionId: 's1', step: { type: 'SEARCH', termIndex: 1 },
    });
  });

  it('never goes back more than 90 days', () => {
    const { days: _days, ...old } = open;
    expect(parseRequest(old)).toEqual({ ...open, days: 90 });
    expect(parseRequest({ ...open, days: 0 })).toEqual({ ...open, days: 90 });
  });

  it.each([
    { ...open, days: 91 }, { ...open, days: -1 }, { ...open, days: 1.5 }, { ...open, days: '7' },
    null, 'PING', { type: 'CLICK' }, { type: 'STEP', sessionId: 's1', step: { type: 'APPLY' } },
    { type: 'STEP', sessionId: 's1', step: { type: 'SEARCH', termIndex: 'java' } }, { type: 'STOP', sessionId: '../x' },
    { ...open, board: 'EVIL' }, { ...open, board: 'toString' }, { ...open, minutes: 31 }, { ...open, minutes: NaN },
    { ...open, terms: [] }, { ...open, terms: ['x'.repeat(81)] }, { ...open, itemType: 'POST' }, { ...open, mode: 'HIDDEN' },
  ])('rejects %j', (m) => expect(parseRequest(m)).toBeNull());
});
