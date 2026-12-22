import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, throwError } from 'rxjs';

import { AnalysisOptionId, ManualOptionId } from '../api.models';
import { API_BASE, mapHttpError } from '../api.service';
import { PowerManualPrompt, PowerManualResultRequest, PowerResult } from './power.models';

/** HTTP calls for Power my CV (specs/004-power-my-cv/contracts/openapi-delta.yaml). */
@Injectable({ providedIn: 'root' })
export class PowerApiService {
  private readonly http = inject(HttpClient);

  /**
   * POST /api/v1/power-cvs (multipart/form-data): texFile, jobDescription, consent,
   * option (optional), trainingConsent (sent only when true).
   */
  tailor(
    texFile: File,
    jobDescription: string,
    consent: boolean,
    option?: AnalysisOptionId | null,
    trainingConsent = false,
  ): Observable<PowerResult> {
    const body = new FormData();
    body.append('texFile', texFile, texFile.name);
    body.append('jobDescription', jobDescription);
    body.append('consent', String(consent));
    if (option) body.append('option', option);
    if (trainingConsent) body.append('trainingConsent', 'true');
    return this.http
      .post<PowerResult>(`${API_BASE}/power-cvs`, body)
      .pipe(catchError((err) => throwError(() => mapHttpError(err))));
  }

  /** POST /api/v1/power-manual-prompts (multipart): the copy-paste prompt and the decoded source. */
  manualPrompt(texFile: File, jobDescription: string, consent: boolean, option: ManualOptionId): Observable<PowerManualPrompt> {
    const body = new FormData();
    body.append('texFile', texFile, texFile.name);
    body.append('jobDescription', jobDescription);
    body.append('consent', String(consent));
    body.append('option', option);
    return this.http
      .post<PowerManualPrompt>(`${API_BASE}/power-manual-prompts`, body)
      .pipe(catchError((err) => throwError(() => mapHttpError(err))));
  }

  /** POST /api/v1/power-manual-results (JSON): the pasted answer plus the source sent back. */
  manualResult(request: PowerManualResultRequest): Observable<PowerResult> {
    return this.http
      .post<PowerResult>(`${API_BASE}/power-manual-results`, request)
      .pipe(catchError((err) => throwError(() => mapHttpError(err))));
  }
}
