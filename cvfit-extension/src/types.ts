/** Shared types: contracts/extension-messages.md. Mirrored in cvfit-web/src/app/core/jobs/jobs.models.ts. */
export type Board = 'WUZZUF' | 'INDEED' | 'NAUKRIGULF' | 'BAYT' | 'LINKEDIN' | 'FACEBOOK';
export type ItemType = 'AD' | 'POST';
export type Mode = 'INCOGNITO' | 'OWN_ACCOUNT';

/** Everything here is read from the page, never written by the AI (FR-022). */
export interface FoundItem {
  id: string;
  type: ItemType;
  title: string | null;
  /** Who shared it; posts only. */
  author?: string | null;
  /** The group it was found in. */
  group?: string | null;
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
  /** Only jobs posted in the last N days, 1 to 90. */
  days: number;
}

export type PauseReason = 'LOGIN' | 'CAPTCHA' | 'BLOCKED' | 'LEFT_BOARD';
/** Why nothing was read: no jobs or posts recognised on the page, or not a search page at all. */
export type PageNote = 'NOTHING_SEEN' | 'OTHER_PAGE';
export type CloseReason = 'TIME_UP' | 'STOPPED' | 'WINDOW_CLOSED' | 'PAGE_GONE';
export type ErrorReason = 'NO_PRIVATE_ACCESS' | 'NO_SITE_ACCESS' | 'PAGE_UNREADABLE' | 'BAD_REQUEST';

export type PageRequest =
  | { type: 'PING' }
  | { type: 'OPEN_SETUP' }
  | { type: 'CHECK_ACCESS'; boards: Board[] }
  | ({ type: 'OPEN' } & OpenRequest)
  | { type: 'COLLECT'; sessionId: string }
  | { type: 'STEP'; sessionId: string; step: AgentStep; result?: StepResult }
  | { type: 'STOP'; sessionId: string }
  | { type: 'HEARTBEAT' };

export type Reply =
  | { type: 'PONG'; version: string; privateAllowed: boolean }
  | { type: 'ACCESS'; allowed: Board[] }
  | { type: 'OPENED'; deadline: number; guided: boolean }
  | { type: 'ITEMS'; items: FoundItem[]; atEnd: boolean; hasNextPage: boolean; note?: PageNote; from?: string }
  | { type: 'PAUSED'; reason: PauseReason }
  | { type: 'CLOSED'; reason: CloseReason }
  | { type: 'ALIVE'; open: string[] }
  | { type: 'ERROR'; reason: ErrorReason };

/** Commands the background sends to the reader script inside a board page. */
export type ReaderCommand =
  | { cmd: 'collect'; board: Board; itemType: ItemType; seen: string[]; expand?: boolean; ms?: number }
  | { cmd: 'scroll'; board: Board; itemType: ItemType; seen: string[]; expand?: boolean; ms?: number }
  | { cmd: 'groups'; board: Board }
  | { cmd: 'detail'; board: Board; itemId: string; url: string };

/** A group the user is in, from the board's own list of them. */
export interface Group {
  id: string;
  name: string;
  /** True when only members can read it. */
  closed?: boolean;
}

/** How CVFit judged the posts of the last reply. */
export interface StepResult {
  read: number;
  good: number;
  old: number;
}

export type ReaderReply =
  | { state: 'OK'; items: FoundItem[]; atEnd: boolean; onPage: number; otherPage?: boolean; groups?: Group[]; /** More was read than fits in one reply. */ more?: boolean; /** The board says this is its last result page. */ lastPage?: boolean }
  | { state: PauseReason };
