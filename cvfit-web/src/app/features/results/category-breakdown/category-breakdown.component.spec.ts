import { ComponentFixture, TestBed } from '@angular/core/testing';
import { axe } from 'jest-axe';

import { CategoryBreakdownComponent, bandFor } from './category-breakdown.component';
import { CategoryScore } from '../../../core/api.models';
import { makeResult } from '../../../testing/fixtures';

describe('CategoryBreakdownComponent', () => {
  let fixture: ComponentFixture<CategoryBreakdownComponent>;
  let el: HTMLElement;

  async function render(categories: CategoryScore[]): Promise<void> {
    fixture.componentRef.setInput('categories', categories);
    await fixture.whenStable();
  }

  beforeEach(async () => {
    fixture = TestBed.createComponent(CategoryBreakdownComponent);
    el = fixture.nativeElement;
    await render(makeResult().breakdown);
  });

  it('renders all four categories with weights as percentages', () => {
    const items = el.querySelectorAll('li.category');
    expect(items.length).toBe(4);
    expect(el.querySelector('[data-category="SKILLS"]')!.textContent).toContain('Weight 40%');
    expect(el.querySelector('[data-category="EDUCATION"]')!.textContent).toContain('Weight 10%');
  });

  it('shows "Not assessed" and no score bar for an unassessed category', () => {
    const edu = el.querySelector('[data-category="EDUCATION"]')!;
    expect(edu.textContent).toContain('Not assessed');
    expect(edu.querySelector('[role="progressbar"]')).toBeNull();
    expect(el.querySelector('[data-testid="category-bar-EDUCATION"]')).toBeNull();
    expect(edu.textContent).toContain('The job states no education requirement.');
  });

  it('shows a score bar and reasons for an assessed category', () => {
    const skills = el.querySelector('[data-category="SKILLS"]')!;
    expect(skills.textContent).toContain('80/100');
    const bar = el.querySelector('[data-testid="category-bar-SKILLS"]')!;
    expect(bar).not.toBeNull();
    expect(bar.getAttribute('role')).toBe('progressbar');
    expect(bar.getAttribute('aria-valuenow')).toBe('80');
    expect(bar.getAttribute('aria-valuetext')).toBe('80 out of 100, High');
    expect(skills.textContent).toContain('Strong Spring Boot evidence.');
  });

  it('bands scores Low < 50, Medium 50–74, High ≥ 75 in text and CSS class', async () => {
    const cases: [number, string][] = [
      [49, 'Low'],
      [50, 'Medium'],
      [74, 'Medium'],
      [75, 'High'],
    ];
    for (const [score, label] of cases) {
      await render([{ category: 'SKILLS', score, weight: 0.4, assessed: true, reasons: [] }]);
      const item = el.querySelector('[data-category="SKILLS"]')!;
      expect(item.querySelector('.band-label')!.textContent!.trim()).toBe(label);
      expect(el.querySelector('[data-testid="category-bar-SKILLS"]')!.classList).toContain(`band-${label.toLowerCase()}`);
    }
    expect(bandFor(null)).toBe('NOT_ASSESSED');
  });

  it('sizes the bar fill to the score', () => {
    const fill = el.querySelector<HTMLElement>('[data-testid="category-bar-EXPERIENCE"] .fill')!;
    expect(fill.style.width).toBe('60%');
  });

  it('has no axe violations', async () => {
    expect(await axe(el)).toHaveNoViolations();
  });
});
