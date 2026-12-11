import { TestBed } from '@angular/core/testing';

import { THEME_STORAGE_KEY, ThemeService } from './theme.service';

describe('ThemeService', () => {
  const root = () => document.documentElement;

  beforeEach(() => {
    localStorage.clear();
    delete root().dataset['theme'];
  });

  afterEach(() => {
    jest.restoreAllMocks();
    localStorage.clear();
    delete root().dataset['theme'];
  });

  it('defaults to system and leaves data-theme unset', () => {
    const service = TestBed.inject(ThemeService);
    expect(service.preference()).toBe('system');
    expect(root().hasAttribute('data-theme')).toBe(false);
  });

  it('applies dark and light to <html data-theme> and saves the choice', () => {
    const service = TestBed.inject(ThemeService);
    service.set('dark');
    expect(service.preference()).toBe('dark');
    expect(root().getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    service.set('light');
    expect(root().getAttribute('data-theme')).toBe('light');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });

  it('removes data-theme for system and stores "system"', () => {
    const service = TestBed.inject(ThemeService);
    service.set('dark');
    service.set('system');
    expect(root().hasAttribute('data-theme')).toBe(false);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('system');
  });

  it('only ever writes the cvfit.theme key', () => {
    const setItem = jest.spyOn(Storage.prototype, 'setItem');
    const service = TestBed.inject(ThemeService);
    service.set('dark');
    service.set('light');
    expect(setItem.mock.calls.every(([key]) => key === THEME_STORAGE_KEY)).toBe(true);
    expect(Object.keys(localStorage)).toEqual([THEME_STORAGE_KEY]);
  });

  it('restores a saved choice on startup', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    const service = TestBed.inject(ThemeService);
    expect(service.preference()).toBe('dark');
    expect(root().getAttribute('data-theme')).toBe('dark');
  });

  it('ignores an invalid stored value', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'purple');
    const service = TestBed.inject(ThemeService);
    expect(service.preference()).toBe('system');
    expect(root().hasAttribute('data-theme')).toBe(false);
  });

  it('still applies the choice when storage throws', () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const service = TestBed.inject(ThemeService);
    expect(service.preference()).toBe('system');
    expect(() => service.set('dark')).not.toThrow();
    expect(service.preference()).toBe('dark');
    expect(root().getAttribute('data-theme')).toBe('dark');
  });
});
