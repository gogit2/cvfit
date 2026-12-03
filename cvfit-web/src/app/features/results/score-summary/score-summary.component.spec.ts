import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ScoreSummaryComponent } from './score-summary.component';

describe('ScoreSummaryComponent', () => {
  let fixture: ComponentFixture<ScoreSummaryComponent>;

  beforeEach(() => {
    fixture = TestBed.createComponent(ScoreSummaryComponent);
  });

  it('shows the overall score', async () => {
    fixture.componentRef.setInput('score', 64);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.number').textContent.trim()).toBe('64');
    expect(fixture.nativeElement.querySelector('.cap-notice')).toBeNull();
  });

  it('shows the cap notice with the reason when capApplied', async () => {
    fixture.componentRef.setInput('score', 75);
    fixture.componentRef.setInput('capApplied', true);
    fixture.componentRef.setInput('capReason', 'Must-have R2 is missing.');
    await fixture.whenStable();
    const notice = fixture.nativeElement.querySelector('.cap-notice');
    expect(notice).not.toBeNull();
    expect(notice.textContent).toContain('Score capped at 75');
    expect(notice.textContent).toContain('Must-have R2 is missing.');
  });

  it('shows which option produced the results', async () => {
    fixture.componentRef.setInput('score', 64);
    fixture.componentRef.setInput('optionName', 'Local model');
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[data-testid="analyzed-with"]').textContent.trim()).toBe(
      'Analyzed with Local model',
    );
  });

  it('shows the unverified-citation count only when > 0', async () => {
    fixture.componentRef.setInput('score', 64);
    fixture.componentRef.setInput('unverifiedCitations', 0);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[data-testid="unverified-citations"]')).toBeNull();

    fixture.componentRef.setInput('unverifiedCitations', 1);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[data-testid="unverified-citations"] p').textContent.trim()).toBe(
      '1 citation could not be verified in your CV and was treated as a gap.',
    );

    fixture.componentRef.setInput('unverifiedCitations', 3);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[data-testid="unverified-citations"] p').textContent.trim()).toBe(
      '3 citations could not be verified in your CV and were treated as gaps.',
    );
  });
});
