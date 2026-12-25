import { api } from '../api';
import { Reply } from '../types';
import { parseRequest } from './messages';

declare const __CVFIT_ORIGINS__: string[];

/** Relays checked messages between the CVFit page and the background (contracts/extension-messages.md). */
if (window.top === window && __CVFIT_ORIGINS__.includes(location.origin)) {
  const send = (requestId: string, reply: Reply) =>
    window.postMessage({ source: 'cvfit-extension', version: 1, requestId, reply }, location.origin);

  window.addEventListener('message', (event) => {
    const data = event.data as Record<string, unknown> | null;
    if (event.source !== window || event.origin !== location.origin) return;
    if (data?.['source'] !== 'cvfit' || data['version'] !== 1 || typeof data['requestId'] !== 'string') return;
    const requestId = data['requestId'];
    const request = parseRequest(data['request']);
    if (!request) {
      send(requestId, { type: 'ERROR', reason: 'BAD_REQUEST' });
      return;
    }
    api.runtime.sendMessage(request).then(
      (reply: Reply | undefined) => send(requestId, reply ?? { type: 'ERROR', reason: 'PAGE_UNREADABLE' }),
      () => send(requestId, { type: 'ERROR', reason: 'PAGE_UNREADABLE' }),
    );
  });

  // Leaving or refreshing CVFit ends every session at once.
  window.addEventListener('pagehide', () => {
    api.runtime.sendMessage({ type: 'PAGE_GONE' }).catch(() => undefined);
  });
}
