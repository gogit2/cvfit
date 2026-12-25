import { ErrorCode } from '../../core/api.models';

/** Steps of /power (spec 004). */
export enum PowerStep {
  UPLOAD = 'UPLOAD',
  JOB = 'JOB',
  OPTION = 'OPTION',
  MANUAL = 'MANUAL',
  REVIEW = 'REVIEW',
}

export const POWER_STEP_TITLES: Record<PowerStep, string> = {
  [PowerStep.UPLOAD]: 'Upload your LaTeX CV',
  [PowerStep.JOB]: 'Paste the job description',
  [PowerStep.OPTION]: 'Choose who tailors it',
  [PowerStep.MANUAL]: 'Run it with your AI',
  [PowerStep.REVIEW]: 'Review and download',
};

export const POWER_PRIVACY_NOTE =
  'Only your CV text is used — never your header (name, contact details), comments or LaTeX layout. ' +
  'Nothing is saved; your new file is built in this browser.';

const UPLOAD_ERRORS: readonly string[] = ['CV_FILE_MISSING', 'FILE_TOO_LARGE', 'NOT_LATEX', 'LATEX_NO_CV_CONTENT', 'LATEX_UNSAFE_TO_EDIT'];
const JOB_ERRORS: readonly string[] = ['JOB_DESCRIPTION_EMPTY', 'JOB_DESCRIPTION_TOO_SHORT', 'JOB_DESCRIPTION_TOO_LONG'];

/** Error → step that fixes it; null when no step can (e.g. network errors). */
export function powerStepForError(code: ErrorCode | string | null | undefined): PowerStep | null {
  if (!code) return null;
  if (UPLOAD_ERRORS.includes(code)) return PowerStep.UPLOAD;
  if (JOB_ERRORS.includes(code)) return PowerStep.JOB;
  if (code.startsWith('MANUAL_ANSWER_')) return PowerStep.MANUAL;
  if (['CONSENT_REQUIRED', 'TRAINING_CONSENT_REQUIRED', 'OPTION_NOT_ENABLED', 'AI_UNAVAILABLE', 'AI_INVALID_OUTPUT', 'RATE_LIMITED', 'API_KEY_REQUIRED', 'API_KEY_INVALID', 'AI_ACCOUNT_LIMIT'].includes(code)) {
    return PowerStep.OPTION;
  }
  return null;
}
