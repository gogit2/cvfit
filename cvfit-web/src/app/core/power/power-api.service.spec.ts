import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ApiError } from '../api.models';
import { POWER_RESULT } from '../../testing/power-fixtures';
import { PowerApiService } from './power-api.service';

describe('PowerApiService', () => {
  let api: PowerApiService;
  let http: HttpTestingController;
  const file = new File(['\\section{Experience}'], 'cv.tex', { type: 'application/x-tex' });

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(PowerApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('posts the multipart form parts', () => {
    let result: unknown;
    api.tailor(file, 'job text', true, 'CLAUDE').subscribe((r) => (result = r));
    const req = http.expectOne('/api/v1/power-cvs');
    expect(req.request.method).toBe('POST');
    const body = req.request.body as FormData;
    expect((body.get('texFile') as File).name).toBe('cv.tex');
    expect(body.get('jobDescription')).toBe('job text');
    expect(body.get('consent')).toBe('true');
    expect(body.get('option')).toBe('CLAUDE');
    expect(body.has('trainingConsent')).toBe(false);
    req.flush(POWER_RESULT);
    expect(result).toEqual(POWER_RESULT);
  });

  it('sends training consent only when given and maps problem errors', () => {
    let error: ApiError | undefined;
    api.tailor(file, 'job', true, 'GEMINI', true).subscribe({ error: (e: ApiError) => (error = e) });
    const req = http.expectOne('/api/v1/power-cvs');
    expect((req.request.body as FormData).get('trainingConsent')).toBe('true');
    req.flush({ code: 'NOT_LATEX', status: 415 }, { status: 415, statusText: 'Unsupported' });
    expect(error?.code).toBe('NOT_LATEX');
    expect(error?.message).toContain('LaTeX');
  });

  it('posts the manual prompt form and the manual result JSON', () => {
    api.manualPrompt(file, 'job', true, 'OPEN_IN_CLAUDE').subscribe();
    const req = http.expectOne('/api/v1/power-manual-prompts');
    const body = req.request.body as FormData;
    expect((body.get('texFile') as File).name).toBe('cv.tex');
    expect(body.get('option')).toBe('OPEN_IN_CLAUDE');
    expect(body.get('consent')).toBe('true');
    req.flush({ prompt: 'p', texSource: 't', desktopUrl: 'd', webUrl: 'w', promptChars: 1 });

    api.manualResult({ option: 'MANUAL', texSource: 't', answer: 'a' }).subscribe();
    const r2 = http.expectOne('/api/v1/power-manual-results');
    expect(r2.request.method).toBe('POST');
    expect(r2.request.body).toEqual({ option: 'MANUAL', texSource: 't', answer: 'a' });
    r2.flush(POWER_RESULT);
  });
});
