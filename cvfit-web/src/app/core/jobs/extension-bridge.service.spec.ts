import { TestBed } from '@angular/core/testing';
import { ExtensionBridge } from './extension-bridge.service';

describe('ExtensionBridge', () => {
  let post: jest.SpyInstance;
  let bridge: ExtensionBridge;
  const answer = (data: object, over: object = {}) =>
    window.dispatchEvent(new MessageEvent('message', { data, origin: location.origin, source: window, ...over }));

  beforeEach(() => {
    jest.useFakeTimers();
    post = jest.spyOn(window, 'postMessage').mockImplementation(() => undefined);
    bridge = TestBed.inject(ExtensionBridge);
  });
  afterEach(() => {
    post.mockRestore();
    jest.useRealTimers();
  });

  it('matches the answer to the request and ignores strangers', async () => {
    const reply = bridge.send({ type: 'PING' });
    const { requestId, request } = post.mock.calls[0][0];
    expect(request).toEqual({ type: 'PING' });
    const good = { source: 'cvfit-extension', version: 1, requestId, reply: { type: 'PONG', version: '1', privateAllowed: true } };
    answer({ ...good, reply: { type: 'ERROR', reason: 'x' } }, { origin: 'https://evil.io' });
    answer({ ...good, reply: { type: 'ERROR', reason: 'x' } }, { source: null });
    answer({ ...good, requestId: 'other' });
    answer(good);
    expect(await reply).toMatchObject({ type: 'PONG' });
  });

  it('returns null when no extension answers', async () => {
    const reply = bridge.send({ type: 'PING' });
    jest.advanceTimersByTime(1500);
    expect(await reply).toBeNull();
  });
});
