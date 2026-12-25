import { DOCUMENT, Injectable, inject } from '@angular/core';

import { ExtensionReply, ExtensionRequest } from './jobs.models';

/** Steps wait for pages to load; a missing extension should be noticed quickly. */
const TIMEOUT_MS = { PING: 1500, default: 90_000 };

/** Talks to the CVFit extension's content script (specs/005-job-search/contracts/extension-messages.md). */
@Injectable({ providedIn: 'root' })
export class ExtensionBridge {
  private readonly window = inject(DOCUMENT).defaultView!;
  private readonly waiting = new Map<string, (reply: ExtensionReply | null) => void>();
  private counter = 0;

  constructor() {
    this.window.addEventListener('message', (event: MessageEvent) => {
      const data = event.data as { source?: unknown; version?: unknown; requestId?: unknown; reply?: ExtensionReply } | null;
      if (event.source !== this.window || event.origin !== this.window.location.origin) return;
      if (data?.source !== 'cvfit-extension' || data.version !== 1 || typeof data.requestId !== 'string') return;
      const resolve = this.waiting.get(data.requestId);
      if (resolve && data.reply) resolve(data.reply);
    });
  }

  /** The extension's reply, or null when it doesn't answer in time. */
  send(request: ExtensionRequest): Promise<ExtensionReply | null> {
    const requestId = `r${++this.counter}`;
    return new Promise((resolve) => {
      const done = (reply: ExtensionReply | null) => {
        clearTimeout(timer);
        this.waiting.delete(requestId);
        resolve(reply);
      };
      const timer = setTimeout(() => done(null), request.type === 'PING' ? TIMEOUT_MS.PING : TIMEOUT_MS.default);
      this.waiting.set(requestId, done);
      this.window.postMessage({ source: 'cvfit', version: 1, requestId, request }, this.window.location.origin);
    });
  }
}
