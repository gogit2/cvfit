/**
 * TypeScript mirror of specs/001-cv-match-intro/contracts/openapi.yaml (CVFit API v1.0.0)
 * plus specs/002-analysis-options/contracts/openapi-delta.yaml (v1.1.0).
 * Keep in sync with the contract; do not add fields the API does not define.
 */

export type ErrorCode =
  | 'CV_FILE_MISSING'
  | 'CONSENT_REQUIRED'
  | 'JOB_DESCRIPTION_EMPTY'
  | 'JOB_DESCRIPTION_TOO_SHORT'
  | 'JOB_DESCRIPTION_TOO_LONG'
  | 'INVALID_INTRO_REQUEST'
  | 'FILE_TOO_LARGE'
  | 'UNSUPPORTED_FORMAT'
  | 'UNREADABLE_FILE'
  | 'EMPTY_CV_TEXT'
  | 'RATE_LIMITED'
  | 'AI_INVALID_OUTPUT'
  | 'AI_UNAVAILABLE'
  | 'OPTION_NOT_ENABLED'
  | 'TRAINING_CONSENT_REQUIRED'
  | 'MANUAL_ANSWER_EMPTY'
  | 'MANUAL_ANSWER_TOO_LONG'
  | 'MANUAL_ANSWER_INVALID'
  | 'NOT_LATEX'
  | 'LATEX_NO_CV_CONTENT'
  | 'LATEX_UNSAFE_TO_EDIT'
  | 'INVALID_JOB_SEARCH_REQUEST'
  | 'JOB_SEARCH_BOARD_DISABLED'
  | 'API_KEY_REQUIRED'
  | 'API_KEY_INVALID'
  | 'AI_ACCOUNT_LIMIT';

export const ERROR_CODES: readonly ErrorCode[] = [
  'CV_FILE_MISSING',
  'CONSENT_REQUIRED',
  'JOB_DESCRIPTION_EMPTY',
  'JOB_DESCRIPTION_TOO_SHORT',
  'JOB_DESCRIPTION_TOO_LONG',
  'INVALID_INTRO_REQUEST',
  'FILE_TOO_LARGE',
  'UNSUPPORTED_FORMAT',
  'UNREADABLE_FILE',
  'EMPTY_CV_TEXT',
  'RATE_LIMITED',
  'AI_INVALID_OUTPUT',
  'AI_UNAVAILABLE',
  'OPTION_NOT_ENABLED',
  'TRAINING_CONSENT_REQUIRED',
  'MANUAL_ANSWER_EMPTY',
  'MANUAL_ANSWER_TOO_LONG',
  'MANUAL_ANSWER_INVALID',
  'NOT_LATEX',
  'LATEX_NO_CV_CONTENT',
  'LATEX_UNSAFE_TO_EDIT',
  'INVALID_JOB_SEARCH_REQUEST',
  'JOB_SEARCH_BOARD_DISABLED',
  'API_KEY_REQUIRED',
  'API_KEY_INVALID',
  'AI_ACCOUNT_LIMIT',
];

/** `reason` carried by MANUAL_ANSWER_INVALID problems. */
export type ManualAnswerInvalidReason =
  | 'NOT_JSON'
  | 'MISSING_FIELDS'
  | 'UNKNOWN_REQUIREMENT'
  | 'INCOMPLETE_ASSESSMENTS'
  | 'INTRO_LINES';

export const MANUAL_ANSWER_INVALID_REASONS: readonly ManualAnswerInvalidReason[] = [
  'NOT_JSON',
  'MISSING_FIELDS',
  'UNKNOWN_REQUIREMENT',
  'INCOMPLETE_ASSESSMENTS',
  'INTRO_LINES',
];

export type AnalysisOptionId = 'CLAUDE' | 'LOCAL' | 'GEMINI' | 'GROQ' | 'MANUAL' | 'OPEN_IN_CLAUDE';
export const ANALYSIS_OPTION_IDS: readonly AnalysisOptionId[] = [
  'CLAUDE',
  'LOCAL',
  'GEMINI',
  'GROQ',
  'MANUAL',
  'OPEN_IN_CLAUDE',
];
export type AnalysisOptionKind = 'SERVER' | 'MANUAL';
export type ManualOptionId = Extract<AnalysisOptionId, 'MANUAL' | 'OPEN_IN_CLAUDE'>;

export function isManualOptionId(id: string | null | undefined): id is ManualOptionId {
  return id === 'MANUAL' || id === 'OPEN_IN_CLAUDE';
}

/** GET /api/v1/options item. */
export interface AnalysisOption {
  id: AnalysisOptionId;
  name: string;
  description: string;
  kind: AnalysisOptionKind;
  /** Who receives the CV; shown in the consent notice. */
  recipient: string;
  requiresTrainingConsent: boolean;
  /** The user must enter their own key for this AI. */
  requiresApiKey?: boolean;
  available: boolean;
  unavailableReason?: string | null;
  isDefault: boolean;
}

/** RFC 7807 problem details (application/problem+json). */
export interface Problem {
  type: string;
  title: string;
  status: number;
  detail: string;
  code: ErrorCode;
  retryAfterSeconds?: number;
  instance?: string;
  /** Which option failed (AI_* codes). */
  option?: string;
  /** For MANUAL_ANSWER_INVALID. */
  reason?: ManualAnswerInvalidReason;
}

export type Tone = 'FORMAL' | 'FRIENDLY' | 'CONFIDENT';
export type IntroLines = 2 | 4;
export type IntroLanguage = 'EN' | 'AR';
export type IntroFormat = 'EMAIL_OPENER' | 'LINKEDIN_MESSAGE' | 'COVER_NOTE';

export interface IntroOptions {
  tone?: Tone;
  lines?: IntroLines;
  language?: IntroLanguage;
  format?: IntroFormat;
}

/** Contract defaults for IntroOptions. */
export const DEFAULT_INTRO_OPTIONS: Required<IntroOptions> = {
  tone: 'FORMAL',
  lines: 4,
  language: 'EN',
  format: 'EMAIL_OPENER',
};

export interface IntroParagraph {
  text: string;
  options: IntroOptions;
}

export interface CandidateSkill {
  name: string;
  evidence: string;
}

export interface CandidateExperience {
  title?: string | null;
  organization?: string | null;
  start?: string | null;
  end?: string | null;
  highlights?: string[];
}

export interface CandidateEducation {
  degree?: string | null;
  field?: string | null;
  institution?: string | null;
  year?: string | null;
}

export interface CandidateProfile {
  headline?: string | null;
  totalYearsExperience?: number | null;
  skills: CandidateSkill[];
  experience: CandidateExperience[];
  education: CandidateEducation[];
  certifications: string[];
  languages: string[];
}

export type Seniority = 'JUNIOR' | 'MID' | 'SENIOR' | 'LEAD' | 'UNKNOWN';
export type RequirementCategory = 'SKILLS' | 'EXPERIENCE' | 'EDUCATION';
export type Priority = 'MUST' | 'NICE';

export interface JobRequirement {
  id: string;
  text: string;
  category: RequirementCategory;
  priority: Priority;
}

export interface JobKeyword {
  term: string;
  variants: string[];
}

export interface JobProfile {
  title?: string | null;
  seniority: Seniority;
  requirements: JobRequirement[];
  keywords: JobKeyword[];
}

export type ScoreCategory = 'SKILLS' | 'EXPERIENCE' | 'EDUCATION' | 'KEYWORDS';

export interface CategoryScore {
  category: ScoreCategory;
  score?: number | null;
  weight: number;
  assessed: boolean;
  reasons: string[];
}

export type MatchStatus = 'MET' | 'PARTIAL';

export interface MatchedRequirement {
  requirementId: string;
  requirement: string;
  priority: Priority;
  status: MatchStatus;
  cvEvidence: string;
}

export interface Gap {
  requirementId: string;
  requirement: string;
  priority: Priority;
  note?: string | null;
}

export type SuggestionType = 'REORDER' | 'REPHRASE' | 'HIGHLIGHT' | 'ADD_IF_TRUE';

export interface Suggestion {
  type: SuggestionType;
  text: string;
  relatedRequirementId?: string | null;
}

export interface AnalysisResult {
  overallScore: number;
  capApplied: boolean;
  capReason?: string | null;
  breakdown: CategoryScore[];
  matched: MatchedRequirement[];
  gaps: Gap[];
  suggestions: Suggestion[];
  missingKeywords: string[];
  intro: IntroParagraph;
  candidateProfile: CandidateProfile;
  jobProfile: JobProfile;
  /** Option that produced the result (FR-005). */
  option: AnalysisOptionId;
  /** Matches downgraded to gaps because their evidence was not found in the CV (FR-020). */
  unverifiedCitations: number;
}

/** Request body for POST /api/v1/intros. */
export interface IntroRequest {
  candidateProfile: CandidateProfile;
  jobProfile: JobProfile;
  options: IntroOptions;
  option?: AnalysisOptionId;
  trainingConsent?: boolean;
}

/** POST /api/v1/manual-prompts response. */
export interface ManualPrompt {
  prompt: string;
  /** Redacted CV text; held only in page memory (FR-021). */
  cvText: string;
  introOptions: IntroOptions;
  claudeDesktopUrl: string;
  claudeWebUrl: string;
  promptChars: number;
}

/** POST /api/v1/manual-analyses body. */
export interface ManualAnalysisRequest {
  option: ManualOptionId;
  cvText: string;
  introOptions: IntroOptions;
  answer: string;
}

/** POST /api/v1/manual-prompts/intro body. */
export interface ManualIntroPromptRequest {
  candidateProfile: CandidateProfile;
  jobProfile: JobProfile;
  options: IntroOptions;
}

/** POST /api/v1/manual-prompts/intro response. */
export interface ManualIntroPrompt {
  prompt: string;
}

/** POST /api/v1/manual-intros body. */
export interface ManualIntroRequest {
  answer: string;
  options: IntroOptions;
}

/** Max pasted answer length (FR-017). */
export const MANUAL_ANSWER_MAX = 100_000;
/** Max pasted intro answer length. */
export const MANUAL_INTRO_ANSWER_MAX = 20_000;

/** Client-side error codes that are not part of the API contract. */
export type ClientErrorCode = 'NETWORK_ERROR' | 'UNKNOWN_ERROR';

/** Normalised error shown to the user. */
export interface ApiError {
  code: ErrorCode | ClientErrorCode;
  message: string;
  nextStep: string;
  retryAfterSeconds?: number;
  status?: number;
  /** Option id the error relates to, when known. */
  option?: string;
  /** MANUAL_ANSWER_INVALID reason, when given. */
  reason?: ManualAnswerInvalidReason;
}
