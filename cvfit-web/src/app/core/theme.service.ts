import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

export type ThemePreference = 'light' | 'dark' | 'system';

/** Web Storage only ever holds this and the AI keys the user asked to remember; never CV, job or result data. */
export const THEME_STORAGE_KEY = 'cvfit.theme';

const VALID: readonly ThemePreference[] = ['light', 'dark', 'system'];

export function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === 'string' && (VALID as readonly string[]).includes(value);
}

/**
 * Light / Dark / System theme choice. "System" removes `data-theme` so `color-scheme: light dark`
 * follows the device; Light/Dark set `html[data-theme]`, which forces the color scheme.
 * Storage access is wrapped in try/catch: if the browser blocks it, the choice still applies
 * for the current visit.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly _preference = signal<ThemePreference>('system');

  readonly preference = this._preference.asReadonly();

  constructor() {
    this.apply(this.readStored());
  }

  set(pref: ThemePreference): void {
    if (!isThemePreference(pref)) return;
    this.apply(pref);
    try {
      this.document.defaultView?.localStorage.setItem(THEME_STORAGE_KEY, pref);
    } catch {
      // Storage blocked (private mode, policy): keep the choice for this visit only.
    }
  }

  private apply(pref: ThemePreference): void {
    this._preference.set(pref);
    const root = this.document.documentElement;
    if (pref === 'system') {
      delete root.dataset['theme'];
    } else {
      root.dataset['theme'] = pref;
    }
  }

  private readStored(): ThemePreference {
    try {
      const value = this.document.defaultView?.localStorage.getItem(THEME_STORAGE_KEY);
      return isThemePreference(value) ? value : 'system';
    } catch {
      return 'system';
    }
  }
}
