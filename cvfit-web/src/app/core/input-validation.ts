import { ERROR_MESSAGES, ErrorMessage } from './error-messages';

/** Client-side input rules shared by the wizard steps and the wizard store (server re-checks). */
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const JD_MIN = 100;
export const JD_MAX = 15000;
export const ALLOWED_EXTENSIONS = ['.pdf', '.docx'];
export const ACCEPT_ATTRIBUTE = ALLOWED_EXTENSIONS.join(',');

export type JdError = 'empty' | 'tooShort' | 'tooLong' | null;

/** Shown when several files are dropped or chosen at once (003 US3). */
export const SINGLE_FILE_MESSAGE: ErrorMessage = {
  message: 'Please choose a single file.',
  nextStep: 'Drop or select only your CV: one PDF or Word (.docx) file up to 5 MB.',
};

/** Validates presence, extension and size of the CV file; null when valid. */
export function validateCvFile(file: File | null | undefined): ErrorMessage | null {
  if (!file) return ERROR_MESSAGES.CV_FILE_MISSING;
  const name = file.name.toLowerCase();
  if (!ALLOWED_EXTENSIONS.some((ext) => name.endsWith(ext))) return ERROR_MESSAGES.UNSUPPORTED_FORMAT;
  if (file.size > MAX_FILE_BYTES) return ERROR_MESSAGES.FILE_TOO_LARGE;
  return null;
}

/** Power my CV accepts one LaTeX source file (004 FR-001). */
export const TEX_EXTENSIONS = ['.tex'];
export const TEX_ACCEPT_ATTRIBUTE = TEX_EXTENSIONS.join(',');

export const TEX_FILE_MISSING: ErrorMessage = {
  message: "Please choose your CV's .tex file.",
  nextStep: 'Select the LaTeX source of your CV (a .tex file up to 5 MB).',
};

export const TEX_WRONG_TYPE: ErrorMessage = {
  message: 'Only LaTeX .tex files are supported here.',
  nextStep: 'Choose the .tex source file of your CV (not the PDF).',
};

/** Validates presence, .tex extension and size; null when valid. */
export function validateTexFile(file: File | null | undefined): ErrorMessage | null {
  if (!file) return TEX_FILE_MISSING;
  if (!TEX_EXTENSIONS.some((ext) => file.name.toLowerCase().endsWith(ext))) return TEX_WRONG_TYPE;
  if (file.size === 0) return TEX_FILE_MISSING;
  if (file.size > MAX_FILE_BYTES) return ERROR_MESSAGES.FILE_TOO_LARGE;
  return null;
}

export function isValidTexFile(file: File | null | undefined): file is File {
  return validateTexFile(file) === null;
}

export function isValidCvFile(file: File | null | undefined): file is File {
  return validateCvFile(file) === null;
}

/** Bounds of the trimmed job description (100–15,000 characters). */
export function jdErrorFor(text: string): JdError {
  const n = text.trim().length;
  if (n === 0) return 'empty';
  if (n < JD_MIN) return 'tooShort';
  if (n > JD_MAX) return 'tooLong';
  return null;
}

export function isValidJobDescription(text: string): boolean {
  return jdErrorFor(text) === null;
}

/** Plain-language explanation for the job description bounds. */
export function jdErrorText(text: string): string {
  const n = text.trim().length;
  switch (jdErrorFor(text)) {
    case 'empty':
      return 'Paste the job description (at least 100 characters).';
    case 'tooShort':
      return `The job description is too short — add at least ${JD_MIN - n} more character${JD_MIN - n === 1 ? '' : 's'}.`;
    case 'tooLong':
      return `The job description is too long — remove at least ${(n - JD_MAX).toLocaleString('en-US')} character${n - JD_MAX === 1 ? '' : 's'} (max 15,000).`;
    default:
      return '';
  }
}

/** Human-readable size: B / KB (1 decimal under 10) / MB (1 decimal). */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) {
    const kb = bytes / 1024;
    return kb < 10 ? `${kb.toFixed(1)} KB` : `${Math.round(kb)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** "PDF" or "Word" from the extension (falls back to the MIME type). */
export function fileTypeLabel(file: File): 'PDF' | 'Word' | 'LaTeX' {
  const name = file.name.toLowerCase();
  if (name.endsWith('.tex')) return 'LaTeX';
  if (name.endsWith('.pdf') || file.type === 'application/pdf') return 'PDF';
  return 'Word';
}
