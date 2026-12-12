import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BreakpointObserver, BreakpointState } from '@angular/cdk/layout';
import { BehaviorSubject, map } from 'rxjs';
import { axe } from 'jest-axe';

import { StepperComponent, StepperItem } from './stepper.component';

const STEPS: StepperItem[] = [
  { id: 'UPLOAD', title: 'Upload your CV' },
  { id: 'JOB', title: 'Paste the job description' },
  { id: 'OPTION', title: 'Choose how to analyze' },
  { id: 'RESULTS', title: 'Your CV fit' },
];

describe('StepperComponent', () => {
  let fixture: ComponentFixture<StepperComponent>;
  let el: HTMLElement;
  let narrow$: BehaviorSubject<boolean>;

  async function create(current = 'JOB', completed: string[] = ['UPLOAD'], narrow = false): Promise<void> {
    narrow$ = new BehaviorSubject(narrow);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: BreakpointObserver,
          useValue: {
            observe: () => narrow$.pipe(map((matches) => ({ matches, breakpoints: {} }) as BreakpointState)),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(StepperComponent);
    fixture.componentRef.setInput('steps', STEPS);
    fixture.componentRef.setInput('current', current);
    fixture.componentRef.setInput('completed', completed);
    el = fixture.nativeElement;
    await fixture.whenStable();
  }

  it('renders a Progress nav with an ordered list and marks the current step', async () => {
    await create();
    const nav = el.querySelector('nav')!;
    expect(nav.getAttribute('aria-label')).toBe('Progress');
    expect(nav.querySelector('ol')).not.toBeNull();
    expect(el.querySelectorAll('ol > li').length).toBe(4);
    const current = el.querySelector('[aria-current="step"]')!;
    expect(current.textContent).toContain('Paste the job description');
    expect(el.querySelectorAll('[aria-current]').length).toBe(1);
  });

  it('renders completed steps as buttons that emit goTo', async () => {
    await create();
    const emitted: string[] = [];
    fixture.componentInstance.goTo.subscribe((id) => emitted.push(id));
    const button = el.querySelector<HTMLButtonElement>('[data-step="UPLOAD"] button')!;
    expect(button).not.toBeNull();
    expect(button.textContent).toContain('(completed)');
    button.click();
    expect(emitted).toEqual(['UPLOAD']);
  });

  it('does not make future steps focusable', async () => {
    await create();
    for (const id of ['OPTION', 'RESULTS']) {
      const li = el.querySelector(`[data-step="${id}"]`)!;
      expect(li.querySelector('button, a, [tabindex]')).toBeNull();
    }
  });

  it('does not emit while disabled', async () => {
    await create();
    fixture.componentRef.setInput('disabled', true);
    await fixture.whenStable();
    const emitted: string[] = [];
    fixture.componentInstance.goTo.subscribe((id) => emitted.push(id));
    const button = el.querySelector<HTMLButtonElement>('[data-step="UPLOAD"] button')!;
    expect(button.disabled).toBe(true);
    button.click();
    expect(emitted).toEqual([]);
  });

  it('collapses to "Step N of M — Title" with a progress bar below 600 px', async () => {
    await create('JOB', ['UPLOAD'], true);
    expect(el.querySelector('nav')!.getAttribute('aria-label')).toBe('Progress');
    expect(el.querySelector('.compact-label')!.textContent!.replace(/\s+/g, ' ').trim()).toBe(
      'Step 2 of 4 — Paste the job description',
    );
    expect(el.querySelector('mat-progress-bar')).not.toBeNull();
    expect(el.querySelector('ol')).toBeNull();

    narrow$.next(false);
    await fixture.whenStable();
    expect(el.querySelector('ol')).not.toBeNull();
  });

  it('has no axe violations (full and compact)', async () => {
    await create();
    expect(await axe(el)).toHaveNoViolations();
    TestBed.resetTestingModule();
    await create('JOB', ['UPLOAD'], true);
    expect(await axe(el)).toHaveNoViolations();
  });
});
