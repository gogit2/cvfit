import { DOCUMENT } from '@angular/common';
import { HttpInterceptorFn } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';

import { AnalysisOption } from './api.models';

/** Holds the keys the user chose to have remembered on this device; absent otherwise. */
export const API_KEYS_STORAGE_KEY = 'cvfit.api-keys';
export const API_KEY_HEADER = 'X-AI-Key';

type Keys = Readonly<Record<string, string>>;

/**
 * The user's own AI keys, one per hosted option. Kept in memory; written to this browser only
 * when the user ticks "Remember this key". Sent to the CVFit backend only, with AI requests.
 */
@Injectable({ providedIn: 'root' })
export class ApiKeyStore {
  private readonly storage = this.openStorage();
  private readonly keys = signal<Keys>(this.readStored());
  private readonly rememberedIds = signal<ReadonlySet<string>>(new Set(Object.keys(this.keys())));

  key(option: string): string {
    return this.keys()[option] ?? '';
  }

  isValid(option: string): boolean {
    return /^[\x21-\x7e]{8,300}$/.test(this.key(option));
  }

  /** False while the option still needs a key from the user. */
  ready(option: AnalysisOption): boolean {
    return !option.requiresApiKey || this.isValid(option.id);
  }

  isRemembered(option: string): boolean {
    return this.rememberedIds().has(option);
  }

  set(option: string, value: string): void {
    this.keys.update((k) => ({ ...k, [option]: value.trim() }));
    this.save();
  }

  setRemembered(option: string, on: boolean): void {
    const ids = new Set(this.rememberedIds());
    if (on) ids.add(option);
    else ids.delete(option);
    this.rememberedIds.set(ids);
    this.save();
  }

  private save(): void {
    const kept = Object.entries(this.keys()).filter(([id]) => this.isRemembered(id) && this.isValid(id));
    try {
      if (kept.length) this.storage?.setItem(API_KEYS_STORAGE_KEY, JSON.stringify(Object.fromEntries(kept)));
      else this.storage?.removeItem(API_KEYS_STORAGE_KEY);
    } catch {
      // Storage blocked or full: the key still works until the page is refreshed.
    }
  }

  private openStorage(): Storage | undefined {
    const view = inject(DOCUMENT).defaultView;
    try {
      return view?.localStorage;
    } catch {
      return undefined;
    }
  }

  private readStored(): Keys {
    try {
      const value: unknown = JSON.parse(this.storage?.getItem(API_KEYS_STORAGE_KEY) ?? '{}');
      if (!value || typeof value !== 'object') return {};
      return Object.fromEntries(Object.entries(value).filter((e): e is [string, string] => typeof e[1] === 'string'));
    } catch {
      return {};
    }
  }
}

/** Adds the user's key to CVFit requests that name an AI option with a key; no other request gets it. */
export const apiKeyInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/')) return next(req);
  const body: unknown = req.body;
  const option = body instanceof FormData ? body.get('option') : (body as { option?: unknown } | null)?.option;
  const key = typeof option === 'string' ? inject(ApiKeyStore).key(option) : '';
  return next(key ? req.clone({ setHeaders: { [API_KEY_HEADER]: key } }) : req);
};
