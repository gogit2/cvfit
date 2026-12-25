import { Injectable } from '@angular/core';

/**
 * Passes a job description (and, from job search, the CV file) to the match wizard or /power.
 * Memory only; the values are cleared as soon as they are taken, so they are used at most once.
 */
@Injectable({ providedIn: 'root' })
export class JobHandoffService {
  private value: string | null = null;
  private cv: File | null = null;

  set(jobDescription: string, cvFile: File | null = null): void {
    this.value = jobDescription;
    this.cv = cvFile;
  }

  take(): string | null {
    const v = this.value;
    this.value = null;
    return v;
  }

  takeCv(): File | null {
    const f = this.cv;
    this.cv = null;
    return f;
  }
}
