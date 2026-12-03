import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, throwError } from 'rxjs';

import {
  AnalysisOption,
  AnalysisOptionId,
  AnalysisResult,
  ApiError,
  CandidateProfile,
  ERROR_CODES,
  ErrorCode,
  IntroOptions,
  IntroParagraph,
  IntroRequest,
  JobProfile,
  MANUAL_ANSWER_INVALID_REASONS,
  ManualAnalysisRequest,
  ManualAnswerInvalidReason,
  ManualIntroPrompt,
  ManualIntroPromptRequest,
  ManualIntroRequest,
  ManualOptionId,
  ManualPrompt,
} from './api.models';
import { toApiError } from './error-messages';

export const API_BASE = '/api/v1';

/** Fallback mapping when a response has no recognised `code`. */
const STATUS_FALLBACK: Record<number, ErrorCode> = {
  413: 'FILE_TOO_LARGE',
  415: 'UNSUPPORTED_FORMAT',
  429: 'RATE_LIMITED',
  502: 'AI_UNAVAILABLE', // e.g. gateway/proxy failure without a problem body
  503: 'AI_UNAVAILABLE',
  504: 'AI_UNAVAILABLE',
};

/** Option routing for server-side requests (002). */
export interface OptionSelection {
  option?: AnalysisOptionId;
  /** Sent only when true (required for options that need training-use consent). */
  trainingConsent?: boolean;
}

function jsonBlob(value: unknown): Blob {
  return new Blob([JSON.stringify(value)], { type: 'application/json' });
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  /** GET /api/v1/options — enabled analysis options with current availability. */
  getOptions(): Observable<AnalysisOption[]> {
    return this.http
      .get<AnalysisOption[]>(`${API_BASE}/options`)
      .pipe(catchError((err) => throwError(() => mapHttpError(err))));
  }

  /**
   * POST /api/v1/analyses (multipart/form-data).
   * Parts: cvFile (binary), jobDescription (text), consent ("true"/"false"),
   * introOptions (optional, JSON Blob with type application/json),
   * option (optional, option id), trainingConsent (optional, "true").
   */
  analyze(
    cvFile: File,
    jobDescription: string,
    consent: boolean,
    introOptions?: IntroOptions,
    selection: OptionSelection = {},
  ): Observable<AnalysisResult> {
    const body = new FormData();
    body.append('cvFile', cvFile, cvFile.name);
    body.append('jobDescription', jobDescription);
    body.append('consent', String(consent));
    if (introOptions) {
      body.append('introOptions', jsonBlob(introOptions));
    }
    if (selection.option) body.append('option', selection.option);
    if (selection.trainingConsent) body.append('trainingConsent', 'true');
    return this.http
      .post<AnalysisResult>(`${API_BASE}/analyses`, body)
      .pipe(catchError((err) => throwError(() => mapHttpError(err))));
  }

  /** POST /api/v1/intros (application/json). */
  regenerateIntro(
    candidateProfile: CandidateProfile,
    jobProfile: JobProfile,
    options: IntroOptions,
    selection: OptionSelection = {},
  ): Observable<IntroParagraph> {
    const body: IntroRequest = { candidateProfile, jobProfile, options };
    if (selection.option) body.option = selection.option;
    if (selection.trainingConsent) body.trainingConsent = true;
    return this.http
      .post<IntroParagraph>(`${API_BASE}/intros`, body)
      .pipe(catchError((err) => throwError(() => mapHttpError(err))));
  }

  /**
   * POST /api/v1/manual-prompts (multipart/form-data).
   * Parts: cvFile, jobDescription, consent ("true"), option, introOptions (JSON Blob).
   */
  createManualPrompt(
    cvFile: File,
    jobDescription: string,
    consent: boolean,
    option: ManualOptionId,
    introOptions: IntroOptions,
  ): Observable<ManualPrompt> {
    const body = new FormData();
    body.append('cvFile', cvFile, cvFile.name);
    body.append('jobDescription', jobDescription);
    body.append('consent', String(consent));
    body.append('option', option);
    body.append('introOptions', jsonBlob(introOptions));
    return this.http
      .post<ManualPrompt>(`${API_BASE}/manual-prompts`, body)
      .pipe(catchError((err) => throwError(() => mapHttpError(err))));
  }

  /** POST /api/v1/manual-analyses (application/json). */
  createManualAnalysis(request: ManualAnalysisRequest): Observable<AnalysisResult> {
    return this.http
      .post<AnalysisResult>(`${API_BASE}/manual-analyses`, request)
      .pipe(catchError((err) => throwError(() => mapHttpError(err))));
  }

  /** POST /api/v1/manual-prompts/intro (application/json). */
  createManualIntroPrompt(
    candidateProfile: CandidateProfile,
    jobProfile: JobProfile,
    options: IntroOptions,
  ): Observable<ManualIntroPrompt> {
    const body: ManualIntroPromptRequest = { candidateProfile, jobProfile, options };
    return this.http
      .post<ManualIntroPrompt>(`${API_BASE}/manual-prompts/intro`, body)
      .pipe(catchError((err) => throwError(() => mapHttpError(err))));
  }

  /** POST /api/v1/manual-intros (application/json). */
  createManualIntro(answer: string, options: IntroOptions): Observable<IntroParagraph> {
    const body: ManualIntroRequest = { answer, options };
    return this.http
      .post<IntroParagraph>(`${API_BASE}/manual-intros`, body)
      .pipe(catchError((err) => throwError(() => mapHttpError(err))));
  }
}

/** Converts an HttpErrorResponse carrying application/problem+json into an ApiError. */
export function mapHttpError(err: unknown): ApiError {
  if (!(err instanceof HttpErrorResponse)) {
    return toApiError('UNKNOWN_ERROR');
  }
  if (err.status === 0) {
    return toApiError('NETWORK_ERROR', { status: 0 });
  }

  let body: unknown = err.error;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = null;
    }
  }
  const problem = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;

  const rawCode = problem['code'];
  const code: ErrorCode | undefined =
    typeof rawCode === 'string' && (ERROR_CODES as readonly string[]).includes(rawCode)
      ? (rawCode as ErrorCode)
      : STATUS_FALLBACK[err.status];

  let retryAfterSeconds: number | undefined;
  if (typeof problem['retryAfterSeconds'] === 'number') {
    retryAfterSeconds = problem['retryAfterSeconds'] as number;
  } else {
    const header = err.headers?.get('Retry-After');
    const parsed = header ? Number.parseInt(header, 10) : NaN;
    if (Number.isFinite(parsed)) retryAfterSeconds = parsed;
  }

  const option = typeof problem['option'] === 'string' ? (problem['option'] as string) : undefined;
  const rawReason = problem['reason'];
  const reason =
    typeof rawReason === 'string' && (MANUAL_ANSWER_INVALID_REASONS as readonly string[]).includes(rawReason)
      ? (rawReason as ManualAnswerInvalidReason)
      : undefined;

  return toApiError(code ?? 'UNKNOWN_ERROR', { retryAfterSeconds, status: err.status, option, reason });
}
