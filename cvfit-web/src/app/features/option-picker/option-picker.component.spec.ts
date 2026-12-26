import { ComponentFixture, TestBed } from '@angular/core/testing';

import { axe } from 'jest-axe';

import { ApiKeyStore } from '../../core/api-key.store';
import { OptionPickerComponent } from './option-picker.component';
import { AnalysisOption } from '../../core/api.models';
import { pickDefaultOption } from '../../core/analysis.store';
import { makeOption, makeOptions } from '../../testing/fixtures';

describe('OptionPickerComponent', () => {
  let fixture: ComponentFixture<OptionPickerComponent>;
  let el: HTMLElement;
  let emitted: string[];

  async function render(options: AnalysisOption[] = makeOptions(), selected = pickDefaultOption(options)): Promise<void> {
    fixture = TestBed.createComponent(OptionPickerComponent);
    el = fixture.nativeElement;
    emitted = [];
    fixture.componentInstance.selectedChange.subscribe((id) => emitted.push(id));
    fixture.componentRef.setInput('options', options);
    fixture.componentRef.setInput('selected', selected);
    await fixture.whenStable();
  }

  const radio = (id: string) => el.querySelector<HTMLInputElement>(`[data-option="${id}"] input[type="radio"]`)!;

  it('shows each option with its name and description', async () => {
    await render();
    const cards = Array.from(el.querySelectorAll('[data-option]'));
    expect(cards.map((c) => c.getAttribute('data-option'))).toEqual(['CLAUDE', 'LOCAL', 'GEMINI', 'GROQ', 'MANUAL', 'OPEN_IN_CLAUDE']);
    expect(cards[0].textContent).toContain('Claude');
    expect(cards[0].textContent).toContain('Analyzed by Anthropic (Claude).');
    expect(radio('CLAUDE').getAttribute('aria-describedby')).toContain('option-desc-CLAUDE');
  });

  it('preselects the default option', async () => {
    await render();
    expect(radio('CLAUDE').checked).toBe(true);
    expect(radio('GEMINI').checked).toBe(false);
  });

  it('disables unavailable options and shows "Currently unavailable" with the reason', async () => {
    await render();
    expect(radio('LOCAL').disabled).toBe(true);
    const card = el.querySelector('[data-option="LOCAL"]')!;
    expect(card.textContent).toContain('Currently unavailable.');
    expect(card.textContent).toContain('The local model is not responding.');
    expect(el.querySelector('[data-option="CLAUDE"]')!.textContent).not.toContain('Currently unavailable');
  });

  it('preselects another available option when the default is unavailable', async () => {
    await render([
      makeOption({ id: 'LOCAL', name: 'Local model', isDefault: true, available: false }),
      makeOption({ id: 'CLAUDE' }),
    ]);
    expect(radio('CLAUDE').checked).toBe(true);
    expect(radio('LOCAL').checked).toBe(false);
  });

  it('asks for the key only when the chosen option needs one', async () => {
    localStorage.clear();
    const options = [makeOption({ id: 'CLAUDE', requiresApiKey: true }), makeOption({ id: 'LOCAL', name: 'Local model' })];
    await render(options, 'LOCAL');
    expect(el.querySelector('[data-testid="api-key"]')).toBeNull();
    fixture.componentRef.setInput('selected', 'CLAUDE');
    await fixture.whenStable();
    const input = el.querySelector<HTMLInputElement>('[data-testid="api-key"]')!;
    expect(input.type).toBe('password');
    const keys = TestBed.inject(ApiKeyStore);
    const type = async (value: string) => {
      input.value = value;
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    await type('abc');
    expect(el.textContent).toContain("doesn't look like a full API key");
    await type('sk-ant-test-123');
    expect(el.textContent).not.toContain("doesn't look like a full API key");
    expect(keys.key('CLAUDE')).toBe('sk-ant-test-123');
    expect(el.querySelector<HTMLInputElement>('[data-testid="api-key-remember"] input')!.checked).toBe(false);
    expect(localStorage.length).toBe(0);
    expect(await axe(el)).toHaveNoViolations();
  });

  it('emits the chosen option', async () => {
    await render();
    radio('GEMINI').click();
    await fixture.whenStable();
    expect(emitted).toEqual(['GEMINI']);
  });

  it('explains when every server-side option is unavailable', async () => {
    await render([
      makeOption({ id: 'CLAUDE', available: false, isDefault: true }),
      makeOption({ id: 'MANUAL', name: 'Use your own AI', kind: 'MANUAL' }),
    ]);
    expect(el.textContent).toContain('The server-side options are currently unavailable. You can still use your own AI.');
    expect(radio('MANUAL').checked).toBe(true);
  });
});
