/** `browser` in Firefox, `chrome` elsewhere; both return promises in Manifest V3. */
export const api: typeof browser = ((globalThis as Record<string, unknown>)['browser'] ??
  (globalThis as Record<string, unknown>)['chrome']) as typeof browser;
