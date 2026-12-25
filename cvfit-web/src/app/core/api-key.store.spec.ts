import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { API_KEYS_STORAGE_KEY, API_KEY_HEADER, ApiKeyStore, apiKeyInterceptor } from './api-key.store';

const KEY = 'sk-ant-test-123';

describe('ApiKeyStore', () => {
  const fresh = () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([apiKeyInterceptor])), provideHttpClientTesting()],
    });
    return TestBed.inject(ApiKeyStore);
  };

  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('keeps a key in memory only by default', () => {
    const store = fresh();
    store.set('CLAUDE', ` ${KEY} `);
    expect(store.key('CLAUDE')).toBe(KEY);
    expect(localStorage.length).toBe(0);
    expect(fresh().key('CLAUDE')).toBe('');
  });

  it('remembers only the ticked key, and forgets it when unticked or emptied', () => {
    let store = fresh();
    store.set('CLAUDE', KEY);
    store.set('GEMINI', 'gemini-key-123');
    store.setRemembered('CLAUDE', true);
    expect(JSON.parse(localStorage.getItem(API_KEYS_STORAGE_KEY)!)).toEqual({ CLAUDE: KEY });
    store = fresh();
    expect([store.key('CLAUDE'), store.isRemembered('CLAUDE'), store.key('GEMINI')]).toEqual([KEY, true, '']);
    store.set('CLAUDE', '');
    expect(localStorage.length).toBe(0);
    store.set('CLAUDE', KEY);
    expect(localStorage.length).toBe(1);
    store.setRemembered('CLAUDE', false);
    expect(localStorage.length).toBe(0);
    expect(store.key('CLAUDE')).toBe(KEY);
  });

  it('ignores broken saved data and keys that cannot be real', () => {
    localStorage.setItem(API_KEYS_STORAGE_KEY, '{oops');
    const store = fresh();
    for (const bad of ['', 'short', 'two words here', 'مفتاح-سري-طويل']) {
      store.set('CLAUDE', bad);
      expect(store.isValid('CLAUDE')).toBe(false);
    }
  });

  it('sends the key only to CVFit, only with requests for that AI', () => {
    fresh().set('CLAUDE', KEY);
    const http = TestBed.inject(HttpClient);
    const mock = TestBed.inject(HttpTestingController);
    const header = (url: string) => mock.expectOne(url).request.headers.get(API_KEY_HEADER);
    const form = (option: string) => {
      const f = new FormData();
      f.append('option', option);
      return f;
    };
    http.post('/api/v1/a', form('CLAUDE')).subscribe();
    http.post('/api/v1/b', { option: 'CLAUDE' }).subscribe();
    http.post('/api/v1/c', form('GEMINI')).subscribe();
    http.get('/api/v1/d').subscribe();
    http.post('https://other.example/e', { option: 'CLAUDE' }).subscribe();
    expect(['/api/v1/a', '/api/v1/b', '/api/v1/c', '/api/v1/d', 'https://other.example/e'].map(header)).toEqual([KEY, KEY, null, null, null]);
  });
});
