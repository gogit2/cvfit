import { ComponentFixture, TestBed } from '@angular/core/testing';
import { axe } from 'jest-axe';

import { ThemeToggleComponent } from './theme-toggle.component';
import { ThemeService } from '../../core/theme.service';

describe('ThemeToggleComponent', () => {
  let fixture: ComponentFixture<ThemeToggleComponent>;
  let el: HTMLElement;
  let service: ThemeService;

  const button = (value: string) =>
    el.querySelector<HTMLButtonElement>(`button[data-theme-choice="${value}"]`)!;

  beforeEach(async () => {
    localStorage.clear();
    delete document.documentElement.dataset['theme'];
    fixture = TestBed.createComponent(ThemeToggleComponent);
    el = fixture.nativeElement;
    service = TestBed.inject(ThemeService);
    await fixture.whenStable();
  });

  afterEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset['theme'];
  });

  it('offers Light, Dark and System with accessible names', () => {
    expect(el.querySelector('[data-testid="theme-toggle"]')!.getAttribute('aria-label')).toBe('Color theme');
    for (const [value, label] of [
      ['light', 'Light'],
      ['dark', 'Dark'],
      ['system', 'System'],
    ]) {
      expect(button(value).getAttribute('aria-label')).toBe(label);
      expect(button(value).textContent).toContain(label);
    }
  });

  it('reflects the current preference', async () => {
    expect(button('system').getAttribute('aria-pressed')).toBe('true');
    expect(button('dark').getAttribute('aria-pressed')).toBe('false');
    service.set('dark');
    await fixture.whenStable();
    expect(button('dark').getAttribute('aria-pressed')).toBe('true');
    expect(button('system').getAttribute('aria-pressed')).toBe('false');
  });

  it('calls ThemeService.set when a choice is selected', async () => {
    const set = jest.spyOn(service, 'set');
    button('light').click();
    await fixture.whenStable();
    expect(set).toHaveBeenCalledWith('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('has no axe violations', async () => {
    expect(await axe(el)).toHaveNoViolations();
  });
});
