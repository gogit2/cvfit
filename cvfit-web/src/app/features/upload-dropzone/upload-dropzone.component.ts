import { ChangeDetectionStrategy, Component, ElementRef, computed, input, output, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import { ErrorMessage } from '../../core/error-messages';
import {
  ACCEPT_ATTRIBUTE,
  SINGLE_FILE_MESSAGE,
  fileTypeLabel,
  formatFileSize,
  validateCvFile,
} from '../../core/input-validation';

/**
 * Drag-and-drop CV upload with keyboard/click browse and a preview card (research R6, FR-012).
 * Emits only valid files; invalid ones show the existing plain-language message and select nothing.
 */
@Component({
  selector: 'app-upload-dropzone',
  imports: [MatButtonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './upload-dropzone.component.html',
  styleUrl: './upload-dropzone.component.scss',
})
export class UploadDropzoneComponent {
  /** Currently selected (valid) file. */
  readonly file = input<File | null>(null);
  readonly fileChange = output<File | null>();
  /** File types offered by the browse dialog (default: PDF and Word). */
  readonly accept = input(ACCEPT_ATTRIBUTE);
  /** Validation for a single chosen file (default: the CV rules). */
  readonly validator = input<(file: File) => ErrorMessage | null>(validateCvFile);
  /** Hint under the drop title. */
  readonly hint = input('PDF or Word (.docx), up to 5 MB');

  private readonly fileInput = viewChild.required<ElementRef<HTMLInputElement>>('fileInput');

  readonly error = signal<ErrorMessage | null>(null);
  readonly dragging = signal(false);
  private dragDepth = 0;

  readonly preview = computed(() => {
    const f = this.file();
    return f ? { name: f.name, sizeLabel: formatFileSize(f.size), typeLabel: fileTypeLabel(f) } : null;
  });

  openBrowser(): void {
    const input = this.fileInput().nativeElement;
    input.value = '';
    input.click();
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
      event.preventDefault();
      this.openBrowser();
    }
  }

  protected onInputChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.handleFiles(input.files);
  }

  protected onDragEnter(event: DragEvent): void {
    event.preventDefault();
    this.dragDepth++;
    this.dragging.set(true);
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    this.dragging.set(true);
  }

  protected onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.dragDepth = Math.max(0, this.dragDepth - 1);
    if (this.dragDepth === 0) this.dragging.set(false);
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragDepth = 0;
    this.dragging.set(false);
    this.handleFiles(event.dataTransfer?.files ?? null);
  }

  remove(): void {
    this.error.set(null);
    this.fileChange.emit(null);
  }

  /** Validates count (exactly one), extension and size; emits the file only when valid. */
  handleFiles(files: FileList | readonly File[] | null): void {
    const list = files ? Array.from(files as ArrayLike<File>) : [];
    if (list.length === 0) return;
    if (list.length > 1) {
      this.error.set(SINGLE_FILE_MESSAGE);
      this.fileChange.emit(null);
      return;
    }
    const err = this.validator()(list[0]);
    this.error.set(err);
    this.fileChange.emit(err ? null : list[0]);
  }
}
