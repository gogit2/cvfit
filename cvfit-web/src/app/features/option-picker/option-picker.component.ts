import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatRadioChange, MatRadioModule } from '@angular/material/radio';

import { AnalysisOption, AnalysisOptionId } from '../../core/api.models';
import { ApiKeyFieldComponent } from './api-key-field.component';

/** Radio cards for the analysis options enabled on the server (FR-001…FR-003a). */
@Component({
  selector: 'app-option-picker',
  imports: [ApiKeyFieldComponent, MatRadioModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './option-picker.component.html',
  styleUrl: './option-picker.component.scss',
})
export class OptionPickerComponent {
  readonly options = input.required<readonly AnalysisOption[]>();
  readonly selected = input<AnalysisOptionId | null>(null);
  readonly disabled = input(false);
  readonly selectedChange = output<AnalysisOptionId>();

  /** The chosen option when it runs on the user's own API key. */
  protected readonly keyOption = computed(() =>
    this.options().find((o) => o.id === this.selected() && o.available && o.requiresApiKey),
  );

  /** True when no server-side option can be used right now (edge case: only manual options left). */
  protected readonly allServerUnavailable = computed(() => {
    const server = this.options().filter((o) => o.kind === 'SERVER');
    return server.length > 0 && server.every((o) => !o.available);
  });

  protected onChange(change: MatRadioChange): void {
    const option = this.options().find((o) => o.id === change.value);
    if (option?.available) this.selectedChange.emit(option.id);
  }
}
