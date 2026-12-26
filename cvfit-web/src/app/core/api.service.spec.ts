import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { ApiService } from './api.service';
import { ApiError } from './api.models';
import { ERROR_MESSAGES } from './error-messages';
import { makeFile, makeIntro, makeManualPrompt, makeOptions, makeResult } from '../testing/fixtures';

function readBlob(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

describe('ApiService', () => {
  let api: ApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  describe('analyze()', () => {
    it('posts multipart form data with cvFile, jobDescription, consent and introOptions JSON part', async () => {
      const file = makeFile('my-cv.pdf');
      let result: unknown;
      api
        .analyze(file, 'JD text', true, { tone: 'FRIENDLY', lines: 2, language: 'AR', format: 'COVER_NOTE' })
        .subscribe((r) => (result = r));

      const req = http.expectOne('/api/v1/analyses');
      expect(req.request.method).toBe('POST');
      const body = req.request.body as FormData;
      expect(body).toBeInstanceOf(FormData);

      const cv = body.get('cvFile') as File;
      expect(cv).toBeInstanceOf(File);
      expect(cv.name).toBe('my-cv.pdf');
      expect(body.get('jobDescription')).toBe('JD text');
      expect(body.get('consent')).toBe('true');

      const options = body.get('introOptions') as Blob;
      expect(options).toBeInstanceOf(Blob);
      expect(options.type).toBe('application/json');
      expect(JSON.parse(await readBlob(options))).toEqual({
        tone: 'FRIENDLY',
        lines: 2,
        language: 'AR',
        format: 'COVER_NOTE',
      });

      // Let the browser set the multipart boundary.
      expect(req.request.headers.has('Content-Type')).toBe(false);

      const payload = makeResult();
      req.flush(payload);
      expect(result).toEqual(payload);
    });

    it('omits introOptions, option and trainingConsent when not given', () => {
      api.analyze(makeFile(), 'JD', true).subscribe();
      const req = http.expectOne('/api/v1/analyses');
      const body = req.request.body as FormData;
      expect(body.has('introOptions')).toBe(false);
      expect(body.has('option')).toBe(false);
      expect(body.has('trainingConsent')).toBe(false);
      req.flush(makeResult());
    });

    it('sends the option part (and trainingConsent=true when given)', () => {
      api.analyze(makeFile(), 'JD', true, {}, { option: 'LOCAL' }).subscribe();
      let req = http.expectOne('/api/v1/analyses');
      expect((req.request.body as FormData).get('option')).toBe('LOCAL');
      expect((req.request.body as FormData).has('trainingConsent')).toBe(false);
      req.flush(makeResult({ option: 'LOCAL' }));

      api.analyze(makeFile(), 'JD', true, {}, { option: 'GEMINI', trainingConsent: true }).subscribe();
      req = http.expectOne('/api/v1/analyses');
      expect((req.request.body as FormData).get('option')).toBe('GEMINI');
      expect((req.request.body as FormData).get('trainingConsent')).toBe('true');
      req.flush(makeResult({ option: 'GEMINI' }));
    });

    it('maps the new option and manual error codes with option and reason', () => {
      let error: ApiError | undefined;
      api.analyze(makeFile(), 'JD', true).subscribe({ error: (e) => (error = e) });
      http.expectOne('/api/v1/analyses').flush(
        { type: 'about:blank', title: 't', status: 503, detail: 'd', code: 'AI_UNAVAILABLE', option: 'GEMINI' },
        { status: 503, statusText: 'Service Unavailable' },
      );
      expect(error?.code).toBe('AI_UNAVAILABLE');
      expect(error?.option).toBe('GEMINI');
      expect(error?.message).toBe('Google Gemini is busy or over its limit right now.');

      api.analyze(makeFile(), 'JD', true).subscribe({ error: (e) => (error = e) });
      http.expectOne('/api/v1/analyses').flush(
        { type: 'about:blank', title: 't', status: 400, detail: 'd', code: 'OPTION_NOT_ENABLED' },
        { status: 400, statusText: 'Bad Request' },
      );
      expect(error?.code).toBe('OPTION_NOT_ENABLED');
      expect(error?.message).toBe(ERROR_MESSAGES.OPTION_NOT_ENABLED.message);
    });

    it("explains Groq's small limit", () => {
      let error: ApiError | undefined;
      api.analyze(makeFile(), 'JD', true).subscribe({ error: (e) => (error = e) });
      http.expectOne('/api/v1/analyses').flush(
        { type: 'about:blank', title: 't', status: 429, detail: 'd', code: 'AI_ACCOUNT_LIMIT', option: 'GROQ' },
        { status: 429, statusText: 'Too Many Requests' },
      );
      expect(error?.message).toContain('Groq');
      expect(error?.nextStep).toContain('Wait a minute');
    });

    it('maps application/problem+json to ApiError with the plain-language message', () => {
      let error: ApiError | undefined;
      api.analyze(makeFile(), 'JD', true).subscribe({ error: (e) => (error = e) });

      http.expectOne('/api/v1/analyses').flush(
        {
          type: 'about:blank',
          title: 'Unprocessable',
          status: 422,
          detail: 'Server detail',
          code: 'EMPTY_CV_TEXT',
        },
        { status: 422, statusText: 'Unprocessable Entity', headers: { 'Content-Type': 'application/problem+json' } },
      );

      expect(error).toEqual({
        code: 'EMPTY_CV_TEXT',
        message: ERROR_MESSAGES.EMPTY_CV_TEXT.message,
        nextStep: ERROR_MESSAGES.EMPTY_CV_TEXT.nextStep,
        status: 422,
      });
    });

    it('carries retryAfterSeconds from the problem body', () => {
      let error: ApiError | undefined;
      api.analyze(makeFile(), 'JD', true).subscribe({ error: (e) => (error = e) });
      http.expectOne('/api/v1/analyses').flush(
        { type: 'about:blank', title: 'Too many', status: 429, detail: 'x', code: 'RATE_LIMITED', retryAfterSeconds: 42 },
        { status: 429, statusText: 'Too Many Requests' },
      );
      expect(error?.code).toBe('RATE_LIMITED');
      expect(error?.retryAfterSeconds).toBe(42);
    });

    it('falls back to the Retry-After header and status when the body has no code', () => {
      let error: ApiError | undefined;
      api.analyze(makeFile(), 'JD', true).subscribe({ error: (e) => (error = e) });
      http.expectOne('/api/v1/analyses').flush('Too many', {
        status: 429,
        statusText: 'Too Many Requests',
        headers: { 'Retry-After': '30' },
      });
      expect(error?.code).toBe('RATE_LIMITED');
      expect(error?.retryAfterSeconds).toBe(30);
    });

    it('parses a problem body delivered as a JSON string', () => {
      let error: ApiError | undefined;
      api.analyze(makeFile(), 'JD', true).subscribe({ error: (e) => (error = e) });
      http.expectOne('/api/v1/analyses').flush(
        JSON.stringify({ type: 'about:blank', title: 't', status: 415, detail: 'd', code: 'UNSUPPORTED_FORMAT' }),
        { status: 415, statusText: 'Unsupported Media Type' },
      );
      expect(error?.code).toBe('UNSUPPORTED_FORMAT');
    });

    it('maps network failures to the generic fallback', () => {
      let error: ApiError | undefined;
      api.analyze(makeFile(), 'JD', true).subscribe({ error: (e) => (error = e) });
      http.expectOne('/api/v1/analyses').error(new ProgressEvent('error'), { status: 0 });
      expect(error).toEqual({
        code: 'NETWORK_ERROR',
        message: ERROR_MESSAGES.NETWORK_ERROR.message,
        nextStep: ERROR_MESSAGES.NETWORK_ERROR.nextStep,
        status: 0,
      });
    });

    it('maps an unknown 500 to UNKNOWN_ERROR', () => {
      let error: ApiError | undefined;
      api.analyze(makeFile(), 'JD', true).subscribe({ error: (e) => (error = e) });
      http.expectOne('/api/v1/analyses').flush({}, { status: 500, statusText: 'Server Error' });
      expect(error?.code).toBe('UNKNOWN_ERROR');
      expect(error?.message).toBe(ERROR_MESSAGES.UNKNOWN_ERROR.message);
    });
  });

  describe('getOptions()', () => {
    it('GETs /api/v1/options', () => {
      let result: unknown;
      api.getOptions().subscribe((r) => (result = r));
      const req = http.expectOne('/api/v1/options');
      expect(req.request.method).toBe('GET');
      req.flush(makeOptions());
      expect(result).toEqual(makeOptions());
    });
  });

  describe('manual endpoints', () => {
    it('createManualPrompt posts multipart with cvFile, jobDescription, consent, option and introOptions', async () => {
      const file = makeFile('cv.pdf');
      let result: unknown;
      api
        .createManualPrompt(file, 'JD', true, 'OPEN_IN_CLAUDE', { tone: 'FORMAL', lines: 2, language: 'EN', format: 'EMAIL_OPENER' })
        .subscribe((r) => (result = r));
      const req = http.expectOne('/api/v1/manual-prompts');
      expect(req.request.method).toBe('POST');
      const body = req.request.body as FormData;
      expect((body.get('cvFile') as File).name).toBe('cv.pdf');
      expect(body.get('jobDescription')).toBe('JD');
      expect(body.get('consent')).toBe('true');
      expect(body.get('option')).toBe('OPEN_IN_CLAUDE');
      const options = body.get('introOptions') as Blob;
      expect(options.type).toBe('application/json');
      expect(JSON.parse(await readBlob(options))).toEqual({ tone: 'FORMAL', lines: 2, language: 'EN', format: 'EMAIL_OPENER' });
      req.flush(makeManualPrompt());
      expect(result).toEqual(makeManualPrompt());
    });

    it('createManualAnalysis posts JSON {option, cvText, introOptions, answer}', () => {
      const request = { option: 'MANUAL' as const, cvText: 'cv', introOptions: { lines: 4 as const }, answer: '{}' };
      api.createManualAnalysis(request).subscribe();
      const req = http.expectOne('/api/v1/manual-analyses');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(request);
      req.flush(makeResult({ option: 'MANUAL' }));
    });

    it('maps MANUAL_ANSWER_INVALID with its reason to a specific fix hint', () => {
      let error: ApiError | undefined;
      api.createManualAnalysis({ option: 'MANUAL', cvText: 'cv', introOptions: {}, answer: 'prose' }).subscribe({
        error: (e) => (error = e),
      });
      http.expectOne('/api/v1/manual-analyses').flush(
        { type: 'about:blank', title: 't', status: 422, detail: 'd', code: 'MANUAL_ANSWER_INVALID', reason: 'NOT_JSON' },
        { status: 422, statusText: 'Unprocessable Entity' },
      );
      expect(error?.code).toBe('MANUAL_ANSWER_INVALID');
      expect(error?.reason).toBe('NOT_JSON');
      expect(error?.nextStep).toBe("Copy the AI's entire answer, including the opening { and closing }.");
    });

    it('createManualIntroPrompt and createManualIntro post JSON', () => {
      const r = makeResult();
      api.createManualIntroPrompt(r.candidateProfile, r.jobProfile, { lines: 2 }).subscribe();
      let req = http.expectOne('/api/v1/manual-prompts/intro');
      expect(req.request.body).toEqual({ candidateProfile: r.candidateProfile, jobProfile: r.jobProfile, options: { lines: 2 } });
      req.flush({ prompt: 'p' });

      api.createManualIntro('{"text":"x"}', { lines: 2 }).subscribe();
      req = http.expectOne('/api/v1/manual-intros');
      expect(req.request.body).toEqual({ answer: '{"text":"x"}', options: { lines: 2 } });
      req.flush(makeIntro());
    });
  });

  describe('regenerateIntro()', () => {
    it('adds option and trainingConsent when given', () => {
      const r = makeResult();
      api.regenerateIntro(r.candidateProfile, r.jobProfile, {}, { option: 'GEMINI', trainingConsent: true }).subscribe();
      const req = http.expectOne('/api/v1/intros');
      expect(req.request.body).toEqual({
        candidateProfile: r.candidateProfile,
        jobProfile: r.jobProfile,
        options: {},
        option: 'GEMINI',
        trainingConsent: true,
      });
      req.flush(makeIntro());
    });

    it('posts JSON with candidateProfile, jobProfile and options', () => {
      const r = makeResult();
      const options = { tone: 'CONFIDENT', lines: 4, language: 'EN', format: 'LINKEDIN_MESSAGE' } as const;
      api.regenerateIntro(r.candidateProfile, r.jobProfile, options).subscribe();

      const req = http.expectOne('/api/v1/intros');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({
        candidateProfile: r.candidateProfile,
        jobProfile: r.jobProfile,
        options,
      });
      req.flush({ text: 'Hi', options });
    });

    it('maps intro errors (e.g. AI_UNAVAILABLE)', () => {
      const r = makeResult();
      let error: ApiError | undefined;
      api.regenerateIntro(r.candidateProfile, r.jobProfile, {}).subscribe({ error: (e) => (error = e) });
      http.expectOne('/api/v1/intros').flush(
        { type: 'about:blank', title: 't', status: 503, detail: 'd', code: 'AI_UNAVAILABLE' },
        { status: 503, statusText: 'Service Unavailable' },
      );
      expect(error?.code).toBe('AI_UNAVAILABLE');
    });
  });
});

describe('MANUAL_ANSWER_INVALID reasons', () => {
  it('has a specific message for every reason', async () => {
    const { MANUAL_ANSWER_INVALID_REASONS } = await import('./api.models');
    const { MANUAL_ANSWER_INVALID_MESSAGES, toApiError } = await import('./error-messages');
    for (const reason of MANUAL_ANSWER_INVALID_REASONS) {
      expect(MANUAL_ANSWER_INVALID_MESSAGES[reason].nextStep.length).toBeGreaterThan(0);
      expect(toApiError('MANUAL_ANSWER_INVALID', { reason }).nextStep).toBe(MANUAL_ANSWER_INVALID_MESSAGES[reason].nextStep);
    }
  });
});

describe('ERROR_MESSAGES', () => {
  it('has a message and next step for every contract error code', async () => {
    const { ERROR_CODES } = await import('./api.models');
    for (const code of ERROR_CODES) {
      expect(ERROR_MESSAGES[code].message.length).toBeGreaterThan(0);
      expect(ERROR_MESSAGES[code].nextStep.length).toBeGreaterThan(0);
    }
  });
});
