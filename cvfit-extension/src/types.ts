/** Shared types: contracts/extension-messages.md. Mirrored in cvfit-web/src/app/core/jobs/jobs.models.ts. */
export type Board = 'WUZZUF' | 'INDEED' | 'NAUKRIGULF' | 'LINKEDIN' | 'FACEBOOK';
export type ItemType = 'AD' | 'POST';
export type Mode = 'INCOGNITO' | 'OWN_ACCOUNT';

/** Everything here is read from the page, never written by the AI (FR-022). */
export interface FoundItem {
  id: string;
  type: ItemType;
  title: string | null;
  company: string | null;
  place: string | null;
  date: string | null;
  text: string;
  url: string;
  /** True when the text comes from the job's own page, not a result card. */
  full: boolean;
}

export type AgentStep =
  | { type: 'SEARCH'; termIndex: number }
  | { type: 'SCROLL' }
  | { type: 'NEXT_PAGE' }
  | { type: 'OPEN_JOB'; itemId: string }
  | { type: 'STOP' };

export interface OpenRequest {
  sessionId: string;
  board: Board;
  itemType: ItemType;
  mode: Mode;
  minutes: number;
  automatic: boolean;
  terms: string[];
  location: string;
  /** Only jobs posted in the last N days; 0 is any time. */
  days: number;
}

export type PauseReason = 'LOGIN' | 'CAPTCHA' | 'BLOCKED' | 'LEFT_BOARD';
export type CloseReason = 'TIME_UP' | 'STOPPED' | 'WINDOW_CLOSED' | 'PAGE_GONE';
export type ErrorReason = 'NO_PRIVATE_ACCESS' | 'NO_SITE_ACCESS' | 'PAGE_UNREADABLE' | 'BAD_REQUEST';

export type PageRequest =
  | { type: 'PING' }
  | { type: 'OPEN_SETUP' }
  | { type: 'CHECK_ACCESS'; boards: Board[] }
  | ({ type: 'OPEN' } & OpenRequest)
  | { type: 'COLLECT'; sessionId: string }
  | { type: 'STEP'; sessionId: string; step: AgentStep }
  | { type: 'STOP'; sessionId: string }
  | { type: 'HEARTBEAT' };

export type Reply =
  | { type: 'PONG'; version: string; privateAllowed: boolean }
  | { type: 'ACCESS'; allowed: Board[] }
  | { type: 'OPENED'; deadline: number }
  | { type: 'ITEMS'; items: FoundItem[]; atEnd: boolean; hasNextPage: boolean }
  | { type: 'PAUSED'; reason: PauseReason }
  | { type: 'CLOSED'; reason: CloseReason }
  | { type: 'ALIVE'; open: string[] }
  | { type: 'ERROR'; reason: ErrorReason };

/** Commands the background sends to the reader script inside a board page. */
export type ReaderCommand =
  | { cmd: 'collect'; board: Board; itemType: ItemType; seen: string[] }
  | { cmd: 'scroll'; board: Board; itemType: ItemType; seen: string[] }
  | { cmd: 'detail'; board: Board; itemId: string; url: string };

export type ReaderReply =
  | { state: 'OK'; items: FoundItem[]; atEnd: boolean; onPage: number }
  | { state: PauseReason };
