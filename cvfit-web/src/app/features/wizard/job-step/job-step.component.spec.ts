import { ComponentFixture, TestBed } from '@angular/core/testing';
import { axe } from 'jest-axe';

import { JobStepComponent } from './job-step.component';
import { AnalysisStore } from '../../../core/analysis.store';
import { ApiService } from '../../../core/api.service';

/** Migrated from the 001 input-form spec (job description counter and bounds). */
describe('JobStepComponent', () => {
  let fixture: ComponentFixture<JobStepComponent>;
  let el: HTMLElement;
  let store: AnalysisStore;

  const textarea = () => el.querySelector<HTMLTextAreaElement>('textarea')!;
  const counter = () => el.querySelector('.jd-counter')!.textContent!.trim();
  const jdError = () => el.querySelector('#jd-error')!.textContent!.trim();

  async function typeJd(text: string): Promise<void> {
    textarea().value = text;
    textarea().dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: {} }] });
    store = TestBed.inject(AnalysisStore);
    fixture = TestBed.createComponent(JobStepComponent);
    el = fixture.nativeElement;
    await fixture.whenStable();
  });

  it('has the step heading and test hook', () => {
    expect(el.querySelector('[data-testid="step-job"] h2')!.textContent).toContain('Paste the job description');
  });

  it('stores the text in memory and shows it again when the step is reopened', async () => {
    await typeJd('Hello job');
    expect(store.jobDescription()).toBe('Hello job');
    const again = TestBed.createComponent(JobStepComponent);
    await again.whenStable();
    expect(again.nativeElement.querySelector('textarea').value).toBe('Hello job');
  });

  it('updates the live counter', async () => {
    expect(counter()).toBe('0 / 15,000');
    await typeJd('a'.repeat(1234));
    expect(counter()).toBe('1,234 / 15,000');
  });

  it('flags 99 characters as too short', async () => {
    await typeJd('a'.repeat(99));
    expect(jdError()).toContain('too short');
    expect(jdError()).toContain('1 more character');
  });

  it('accepts exactly 100 and exactly 15,000 characters', async () => {
    await typeJd('a'.repeat(100));
    expect(jdError()).toBe('');
    await typeJd('a'.repeat(15000));
    expect(jdError()).toBe('');
  });

  it('flags 15,001 characters as too long', async () => {
    await typeJd('a'.repeat(15001));
    expect(jdError()).toContain('too long');
    expect(el.querySelector('.jd-counter')!.classList).toContain('over');
  });

  it('asks for the job description after the field is left empty', async () => {
    textarea().dispatchEvent(new Event('blur'));
    await fixture.whenStable();
    expect(jdError()).toContain('Paste the job description');
  });

  it('has no axe violations', async () => {
    await typeJd('a'.repeat(99));
    expect(await axe(el)).toHaveNoViolations();
  });
});
