import { ComponentFixture, TestBed } from '@angular/core/testing';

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
    expect(cards.map((c) => c.getAttribute('data-option'))).toEqual(['CLAUDE', 'LOCAL', 'GEMINI', 'MANUAL', 'OPEN_IN_CLAUDE']);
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
