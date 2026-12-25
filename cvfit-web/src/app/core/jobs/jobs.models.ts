/** Job search types: specs/005-job-search/contracts (API and extension messages). */
import { AnalysisOptionId } from '../api.models';

export type Board = 'WUZZUF' | 'INDEED' | 'NAUKRIGULF' | 'LINKEDIN' | 'FACEBOOK';
export type ItemType = 'AD' | 'POST';
export type BrowseMode = 'INCOGNITO' | 'OWN_ACCOUNT';
export type FitLabel = 'STRONG_FIT' | 'MAYBE' | 'NO_FIT' | 'NOT_CHECKED';

export const BOARD_NAMES: Record<Board, string> = {
  WUZZUF: 'Wuzzuf',
  INDEED: 'Indeed',
  NAUKRIGULF: 'NaukriGulf',
  LINKEDIN: 'LinkedIn',
  FACEBOOK: 'Facebook',
};

export const FIT_NAMES: Record<FitLabel, string> = {
  STRONG_FIT: 'Strong fit',
  MAYBE: 'Maybe',
  NO_FIT: 'No fit',
  NOT_CHECKED: 'Not checked',
};

export interface JobSeekerProfile {
  headline: string | null;
  totalYearsExperience: number | null;
  skills: string[];
  titles: string[];
  languages: string[];
}

/** CV: the AI suggests searches and judges jobs. TITLES: typed titles, search only, no AI. */
export type SearchMode = 'CV' | 'TITLES';

export interface BoardInfo {
  board: Board;
  supportsAds: boolean;
  supportsPosts: boolean;
  /** False = assisted mode: the user searches and scrolls. */
  automatic: boolean;
}

export interface SearchPlan {
  /** Null when the user typed job titles instead of using a CV. */
  profile: JobSeekerProfile | null;
  searchTerms: string[];
  boards: BoardInfo[];
}

/** Read from the board page by the extension. */
export interface FoundItem {
  id: string;
  type: ItemType;
  title: string | null;
  company: string | null;
  place: string | null;
  date: string | null;
  text: string;
  url: string;
  full: boolean;
}

export interface Judgement {
  itemId: string;
  label: FitLabel;
  reason: string;
  quote: string | null;
  quoteVerified: boolean;
}

export interface AgentStep {
  type: 'SEARCH' | 'SCROLL' | 'NEXT_PAGE' | 'OPEN_JOB' | 'STOP';
  termIndex?: number | null;
  itemId?: string | null;
}

export interface JobStepRequest {
  consent: boolean;
  option: AnalysisOptionId;
  trainingConsent: boolean;
  board: Board;
  profile: JobSeekerProfile;
  searchTerms: string[];
  location: string | null;
  items: Omit<FoundItem, 'url' | 'full'>[];
  session: {
    steps: number;
    pages: number;
    usedTermIndexes: number[];
    atEnd: boolean;
    hasNextPage: boolean;
    fitCount: number;
  };
}

export interface JobStepResult {
  judgements: Judgement[];
  nextStep: AgentStep;
}

/** A found item with its board and judgement. */
export interface JobEntry extends FoundItem {
  board: Board;
  label: FitLabel;
  reason: string;
  quote: string | null;
}

export interface BoardChoice {
  board: Board;
  selected: boolean;
  types: ItemType[];
  mode: BrowseMode;
  accountConsent: boolean;
  minutes: number;
}

export type SessionStatus = 'OPENING' | 'RUNNING' | 'PAUSED' | 'DONE' | 'FAILED';

export interface JobSession {
  id: string;
  board: Board;
  itemType: ItemType;
  automatic: boolean;
  status: SessionStatus;
  message: string;
  deadline: number | null;
  count: number;
  /** Jobs left out because they are older than the chosen range. */
  older: number;
}

export type ExtensionRequest =
  | { type: 'PING' }
  | { type: 'OPEN_SETUP' }
  | { type: 'CHECK_ACCESS'; boards: Board[] }
  | {
      type: 'OPEN';
      sessionId: string;
      board: Board;
      itemType: ItemType;
      mode: BrowseMode;
      minutes: number;
      automatic: boolean;
      terms: string[];
      location: string;
      days: number;
    }
  | { type: 'COLLECT' | 'STOP'; sessionId: string }
  | { type: 'STEP'; sessionId: string; step: AgentStep }
  | { type: 'HEARTBEAT' };

export type ExtensionReply =
  | { type: 'PONG'; version: string; privateAllowed: boolean }
  | { type: 'ACCESS'; allowed: Board[] }
  | { type: 'OPENED'; deadline: number }
  | { type: 'ITEMS'; items: FoundItem[]; atEnd: boolean; hasNextPage: boolean }
  | { type: 'PAUSED'; reason: string }
  | { type: 'CLOSED'; reason: string }
  | { type: 'ALIVE'; open: string[] }
  | { type: 'ERROR'; reason: string };
