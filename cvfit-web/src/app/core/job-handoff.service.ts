import { Injectable } from '@angular/core';

/**
 * Passes a job description from the match results to /power (spec 004 US4). Memory only; the
 * value is cleared as soon as it is taken, so it is used at most once.
 */
@Injectable({ providedIn: 'root' })
export class JobHandoffService {
  private value: string | null = null;

  set(jobDescription: string): void {
    this.value = jobDescription;
  }

  take(): string | null {
    const v = this.value;
    this.value = null;
    return v;
  }
}
