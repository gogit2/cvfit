import {
  ANALYSIS_OPTION_IDS,
  AnalysisOptionId,
  ApiError,
  ClientErrorCode,
  ErrorCode,
  ManualAnswerInvalidReason,
} from './api.models';

export interface ErrorMessage {
  message: string;
  nextStep: string;
}

/** Plain-language message + next step for every API error code (FR-004, FR-023, FR-024). */
export const ERROR_MESSAGES: Record<ErrorCode | ClientErrorCode, ErrorMessage> = {
  CV_FILE_MISSING: {
    message: 'Please choose your CV file.',
    nextStep: 'Select a PDF or Word (.docx) file up to 5 MB, then try again.',
  },
  CONSENT_REQUIRED: {
    message: 'We need your consent before analysing your CV.',
    nextStep: 'Tick the consent box below the job description, then select Analyze.',
  },
  JOB_DESCRIPTION_EMPTY: {
    message: 'The job description is empty.',
    nextStep: 'Paste the full job description (at least 100 characters).',
  },
  JOB_DESCRIPTION_TOO_SHORT: {
    message: 'The job description is too short to analyse.',
    nextStep: 'Paste the full job description — at least 100 characters.',
  },
  JOB_DESCRIPTION_TOO_LONG: {
    message: 'The job description is too long.',
    nextStep: 'Shorten it to 15,000 characters or fewer, keeping the requirements section.',
  },
  INVALID_INTRO_REQUEST: {
    message: "We couldn't regenerate the intro with these details.",
    nextStep: 'Run the analysis again, then try regenerating the intro.',
  },
  FILE_TOO_LARGE: {
    message: 'Your CV file is larger than 5 MB.',
    nextStep: 'Save a smaller version (for example, without images) and upload it again.',
  },
  UNSUPPORTED_FORMAT: {
    message: 'This file type is not supported.',
    nextStep: 'Upload your CV as a PDF or a Word (.docx) file.',
  },
  UNREADABLE_FILE: {
    message: "We couldn't open your CV file. It may be damaged or password-protected.",
    nextStep: 'Remove any password, re-save the file as PDF or .docx, and upload it again.',
  },
  EMPTY_CV_TEXT: {
    message: "We couldn't read any text in your CV.",
    nextStep:
      "If it's a scanned document, upload a text-based PDF or a Word (.docx) file.",
  },
  NOT_LATEX: {
    message: "This file isn't a LaTeX CV.",
    nextStep: "Upload your CV's .tex source file, saved as UTF-8 text.",
  },
  LATEX_NO_CV_CONTENT: {
    message: "We couldn't find CV text in this file.",
    nextStep: 'Upload the .tex file that contains your CV sections (for example \\section{Experience}).',
  },
  LATEX_UNSAFE_TO_EDIT: {
    message: "We couldn't safely edit this file.",
    nextStep: 'Check that it compiles (for example, no missing closing braces), then upload it again.',
  },
  INVALID_JOB_SEARCH_REQUEST: {
    message: "We couldn't continue this job search.",
    nextStep: 'Start the search again.',
  },
  JOB_SEARCH_BOARD_DISABLED: {
    message: "This job board isn't available on this server.",
    nextStep: 'Choose another board.',
  },
  API_KEY_REQUIRED: {
    message: 'This AI needs your own API key.',
    nextStep: 'Enter your key next to the AI choice, or choose another option.',
  },
  API_KEY_INVALID: {
    message: "The AI didn't accept your API key.",
    nextStep: 'Check that you copied the whole key, that it is for the chosen AI, and that it is still active.',
  },
  AI_ACCOUNT_LIMIT: {
    message: 'Your AI account has no credit left or has reached its limit.',
    nextStep: 'Check credit and limits in your AI account, wait and try again, or choose another option.',
  },
  RATE_LIMITED: {
    message: "You've made too many requests in a short time.",
    nextStep: 'Please wait a moment, then try again.',
  },
  AI_INVALID_OUTPUT: {
    message: "We couldn't produce a reliable result this time. No partial results are shown.",
    nextStep: 'Please try again. If it keeps happening, try again in a few minutes.',
  },
  AI_UNAVAILABLE: {
    message: 'The analysis service is busy or unavailable right now.',
    nextStep: 'Please try again in a few minutes.',
  },
  OPTION_NOT_ENABLED: {
    message: 'The selected analysis option is not available on this server.',
    nextStep: 'Reload the page and choose one of the options shown.',
  },
  TRAINING_CONSENT_REQUIRED: {
    message: 'This option needs your extra consent before it can be used.',
    nextStep:
      'Tick the box agreeing that the provider may use your CV and the job description to improve its products, or choose another option.',
  },
  MANUAL_ANSWER_EMPTY: {
    message: 'The answer box is empty.',
    nextStep: "Paste the AI's full answer into the box, then select Submit answer.",
  },
  MANUAL_ANSWER_TOO_LONG: {
    message: 'The pasted answer is longer than 100,000 characters.',
    nextStep: "Paste only the AI's answer to the CVFit prompt, not the whole conversation.",
  },
  MANUAL_ANSWER_INVALID: {
    message: "We couldn't use this answer. It is not in the format CVFit asked for. No partial results are shown.",
    nextStep: "Copy the AI's entire answer and paste it again. If it still fails, ask the AI to answer the prompt again.",
  },
  NETWORK_ERROR: {
    message: "We couldn't reach CVFit.",
    nextStep: 'Check your internet connection and try again.',
  },
  UNKNOWN_ERROR: {
    message: 'Something went wrong.',
    nextStep: 'Please try again. If it keeps happening, try again later.',
  },
};

/** Specific fix hint per MANUAL_ANSWER_INVALID reason. */
export const MANUAL_ANSWER_INVALID_MESSAGES: Record<ManualAnswerInvalidReason, ErrorMessage> = {
  NOT_JSON: {
    message: "We couldn't find the answer's data. No partial results are shown.",
    nextStep: "Copy the AI's entire answer, including the opening { and closing }.",
  },
  MISSING_FIELDS: {
    message: 'The answer is missing parts CVFit needs. No partial results are shown.',
    nextStep:
      "Make sure you copied the whole answer. If it was cut off, ask the AI to continue or to answer the prompt again in exactly the requested format.",
  },
  UNKNOWN_REQUIREMENT: {
    message: "The answer assesses requirements that aren't in its own list of job requirements.",
    nextStep: 'Ask the AI to answer the prompt again, assessing only the requirements it listed (R1, R2, …).',
  },
  INCOMPLETE_ASSESSMENTS: {
    message: "The answer doesn't assess every job requirement exactly once.",
    nextStep: 'Ask the AI to answer the prompt again and assess each requirement exactly once.',
  },
  INTRO_LINES: {
    message: "The intro in the answer doesn't have the number of lines you chose.",
    nextStep: 'Ask the AI to answer the prompt again with an intro of exactly the requested number of lines.',
  },
};

/** Fallback display names when the options list is not available. */
export const DEFAULT_OPTION_NAMES: Record<AnalysisOptionId, string> = {
  CLAUDE: 'Claude',
  LOCAL: 'Local model',
  GEMINI: 'Google Gemini',
  GROQ: 'Groq',
  MANUAL: 'Use your own AI',
  OPEN_IN_CLAUDE: 'Open in Claude',
};

/** Groq's free plan has a small per-minute limit, so waiting or a shorter text usually helps. */
const GROQ_LIMIT_MESSAGE: ErrorMessage = {
  message: "This is over your Groq account's limit right now.",
  nextStep: 'Wait a minute and try again. If it keeps happening, use a shorter CV or job description, or choose another option.',
};

export function defaultOptionName(option: string | null | undefined): string | undefined {
  if (!option) return undefined;
  return (ANALYSIS_OPTION_IDS as readonly string[]).includes(option)
    ? DEFAULT_OPTION_NAMES[option as AnalysisOptionId]
    : undefined;
}

/** Option-aware variants (FR-012): name the option and suggest choosing another one. */
function optionAwareMessage(code: ErrorCode | ClientErrorCode, optionName: string): ErrorMessage | null {
  switch (code) {
    case 'AI_UNAVAILABLE':
      return {
        message: `${optionName} is busy or over its limit right now.`,
        nextStep: 'Choose another option, or try again in a few minutes.',
      };
    case 'AI_INVALID_OUTPUT':
      return {
        message: `${optionName} couldn't produce a reliable result this time. No partial results are shown.`,
        nextStep: 'Try again, or choose another option.',
      };
    default:
      return null;
  }
}

export interface ApiErrorExtras {
  retryAfterSeconds?: number;
  status?: number;
  /** Option id the error relates to. */
  option?: string;
  /** Display name for `option`; defaults to the built-in name for the id. */
  optionName?: string;
  reason?: ManualAnswerInvalidReason;
}

export function toApiError(code: ErrorCode | ClientErrorCode, extras: ApiErrorExtras = {}): ApiError {
  let msg: ErrorMessage = ERROR_MESSAGES[code] ?? ERROR_MESSAGES.UNKNOWN_ERROR;
  if (code === 'MANUAL_ANSWER_INVALID' && extras.reason && MANUAL_ANSWER_INVALID_MESSAGES[extras.reason]) {
    msg = MANUAL_ANSWER_INVALID_MESSAGES[extras.reason];
  }
  if (code === 'AI_ACCOUNT_LIMIT' && extras.option === 'GROQ') {
    msg = GROQ_LIMIT_MESSAGE;
  }
  const optionName = extras.optionName ?? defaultOptionName(extras.option);
  if (optionName) {
    msg = optionAwareMessage(code, optionName) ?? msg;
  }
  const error: ApiError = { code, message: msg.message, nextStep: msg.nextStep };
  if (extras.retryAfterSeconds !== undefined) error.retryAfterSeconds = extras.retryAfterSeconds;
  if (extras.status !== undefined) error.status = extras.status;
  if (extras.option !== undefined) error.option = extras.option;
  if (extras.reason !== undefined) error.reason = extras.reason;
  return error;
}

/**
 * Re-renders an AI_* error so its message names the option (FR-012). Uses the option the
 * server reported, else `fallbackOption` (the option the request was sent with).
 */
export function withOptionName(
  error: ApiError,
  fallbackOption: string | undefined,
  nameOf: (option: string) => string | undefined,
): ApiError {
  const option = error.option ?? fallbackOption;
  if (!option || (error.code !== 'AI_UNAVAILABLE' && error.code !== 'AI_INVALID_OUTPUT')) return error;
  return toApiError(error.code, {
    retryAfterSeconds: error.retryAfterSeconds,
    status: error.status,
    option,
    optionName: nameOf(option),
    reason: error.reason,
  });
}
