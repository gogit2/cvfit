import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, throwError } from 'rxjs';

import { AnalysisOptionId } from '../api.models';
import { API_BASE, mapHttpError } from '../api.service';
import { BoardInfo, JobStepRequest, JobStepResult, SearchPlan } from './jobs.models';

/** HTTP calls for job search (specs/005-job-search/contracts/openapi-delta.yaml). */
@Injectable({ providedIn: 'root' })
export class JobsApiService {
  private readonly http = inject(HttpClient);

  plan(cvFile: File, consent: boolean, option: AnalysisOptionId, trainingConsent: boolean): Observable<SearchPlan> {
    const body = new FormData();
    body.append('cvFile', cvFile, cvFile.name);
    body.append('consent', String(consent));
    body.append('option', option);
    if (trainingConsent) body.append('trainingConsent', 'true');
    return this.http
      .post<SearchPlan>(`${API_BASE}/job-search-plans`, body)
      .pipe(catchError((err) => throwError(() => mapHttpError(err))));
  }

  /** The boards this server offers; needs no CV, consent or AI. */
  boards(): Observable<BoardInfo[]> {
    return this.http.get<BoardInfo[]>(`${API_BASE}/job-boards`).pipe(catchError((err) => throwError(() => mapHttpError(err))));
  }

  step(request: JobStepRequest): Observable<JobStepResult> {
    return this.http
      .post<JobStepResult>(`${API_BASE}/job-search-steps`, request)
      .pipe(catchError((err) => throwError(() => mapHttpError(err))));
  }
}
