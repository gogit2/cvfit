import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { axe } from 'jest-axe';

import { UploadDropzoneComponent } from './upload-dropzone.component';
import { ERROR_MESSAGES } from '../../core/error-messages';
import {
  MAX_FILE_BYTES,
  SINGLE_FILE_MESSAGE,
  TEX_ACCEPT_ATTRIBUTE,
  TEX_WRONG_TYPE,
  formatFileSize,
  validateTexFile,
} from '../../core/input-validation';
import { makeFile } from '../../testing/fixtures';

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

@Component({
  imports: [UploadDropzoneComponent],
  template: `<app-upload-dropzone [file]="file()" (fileChange)="file.set($event)" />`,
})
class HostComponent {
  readonly file = signal<File | null>(null);
}

describe('UploadDropzoneComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let el: HTMLElement;
  let host: HostComponent;

  const zone = () => el.querySelector<HTMLElement>('[data-testid="dropzone"]');
  const preview = () => el.querySelector<HTMLElement>('[data-testid="file-preview"]');
  const errorText = () => el.querySelector('#file-error')?.textContent ?? '';

  function dragEvent(type: string, files: File[] = []): Event {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'dataTransfer', { value: { files, dropEffect: 'none' } });
    return event;
  }

  async function drop(...files: File[]): Promise<void> {
    zone()!.dispatchEvent(dragEvent('drop', files));
    await fixture.whenStable();
  }

  beforeEach(async () => {
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    el = fixture.nativeElement;
    await fixture.whenStable();
  });

  it('accepts only .pdf and .docx in the hidden file input', () => {
    const input = el.querySelector<HTMLInputElement>('input[type="file"]')!;
    expect(input.getAttribute('accept')).toBe('.pdf,.docx');
    expect(zone()!.getAttribute('role')).toBe('button');
    expect(zone()!.getAttribute('tabindex')).toBe('0');
  });

  it('shows a preview with name, size and type for a dropped PDF', async () => {
    await drop(makeFile('my-cv.pdf', 248 * 1024));
    expect(host.file()!.name).toBe('my-cv.pdf');
    const p = preview()!;
    expect(p.textContent).toContain('my-cv.pdf');
    expect(p.querySelector('.size')!.textContent).toBe('248 KB');
    expect(p.querySelector('.type')!.textContent).toBe('PDF');
  });

  it('labels a DOCX as Word with a MB size', async () => {
    await drop(makeFile('cv.docx', Math.round(1.2 * 1024 * 1024), DOCX));
    expect(preview()!.querySelector('.type')!.textContent).toBe('Word');
    expect(preview()!.querySelector('.size')!.textContent).toBe('1.2 MB');
  });

  it('formats sizes as B / KB (1 decimal under 10) / MB', () => {
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(5.25 * 1024)).toBe('5.3 KB');
    expect(formatFileSize(248 * 1024)).toBe('248 KB');
    expect(formatFileSize(1.2 * 1024 * 1024)).toBe('1.2 MB');
  });

  it('rejects an unsupported file with the existing message and selects nothing', async () => {
    await drop(makeFile('cv.txt', 100, 'text/plain'));
    expect(host.file()).toBeNull();
    expect(preview()).toBeNull();
    expect(errorText()).toContain(ERROR_MESSAGES.UNSUPPORTED_FORMAT.message);
  });

  it('rejects a 6 MB file with the existing message', async () => {
    await drop(makeFile('big.pdf', 6 * 1024 * 1024));
    expect(host.file()).toBeNull();
    expect(errorText()).toContain(ERROR_MESSAGES.FILE_TOO_LARGE.message);
  });

  it('accepts a file of exactly 5 MB', async () => {
    await drop(makeFile('ok.pdf', MAX_FILE_BYTES));
    expect(host.file()).not.toBeNull();
    expect(el.querySelector('#file-error')).toBeNull();
  });

  it('asks for a single file when several are dropped', async () => {
    await drop(makeFile('a.pdf'), makeFile('b.pdf'));
    expect(host.file()).toBeNull();
    expect(errorText()).toContain(SINGLE_FILE_MESSAGE.message);
    expect(errorText()).toContain('Please choose a single file');
  });

  it('opens the file browser on Enter and Space', async () => {
    const input = el.querySelector<HTMLInputElement>('input[type="file"]')!;
    const click = jest.spyOn(input, 'click').mockImplementation(() => undefined);
    zone()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    zone()!.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    expect(click).toHaveBeenCalledTimes(2);
  });

  it('selects a file chosen through the browser', async () => {
    const input = el.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, 'files', { value: [makeFile('cv.pdf')], configurable: true });
    input.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(host.file()!.name).toBe('cv.pdf');
  });

  it('Remove clears the selection and shows the drop zone again', async () => {
    await drop(makeFile('cv.pdf'));
    el.querySelector<HTMLButtonElement>('[data-testid="file-remove"]')!.click();
    await fixture.whenStable();
    expect(host.file()).toBeNull();
    expect(preview()).toBeNull();
    expect(zone()).not.toBeNull();
  });

  it('highlights the zone while a file is dragged over it', async () => {
    zone()!.dispatchEvent(dragEvent('dragenter'));
    zone()!.dispatchEvent(dragEvent('dragover'));
    await fixture.whenStable();
    expect(zone()!.classList).toContain('dragging');
    zone()!.dispatchEvent(dragEvent('dragleave'));
    await fixture.whenStable();
    expect(zone()!.classList).not.toContain('dragging');
  });

  it('has no axe violations (empty, error and preview states)', async () => {
    expect(await axe(el)).toHaveNoViolations();
    await drop(makeFile('cv.txt', 100, 'text/plain'));
    expect(await axe(el)).toHaveNoViolations();
    await drop(makeFile('cv.pdf'));
    expect(await axe(el)).toHaveNoViolations();
  });
});

@Component({
  imports: [UploadDropzoneComponent],
  template: `<app-upload-dropzone
    [file]="file()"
    [accept]="accept"
    [validator]="validate"
    hint="LaTeX source (.tex), up to 5 MB"
    (fileChange)="file.set($event)"
  />`,
})
class TexHostComponent {
  readonly file = signal<File | null>(null);
  readonly accept = TEX_ACCEPT_ATTRIBUTE;
  readonly validate = validateTexFile;
}

describe('UploadDropzoneComponent in .tex mode (004)', () => {
  it('accepts .tex only, shows the LaTeX hint and rejects a PDF', async () => {
    const fixture = TestBed.createComponent(TexHostComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('input[type="file"]')?.getAttribute('accept')).toBe('.tex');
    expect(el.textContent).toContain('LaTeX source (.tex), up to 5 MB');

    const dz = fixture.debugElement.query((d) => d.componentInstance instanceof UploadDropzoneComponent)
      .componentInstance as UploadDropzoneComponent;
    dz.handleFiles([new File(['%PDF'], 'cv.pdf', { type: 'application/pdf' })]);
    fixture.detectChanges();
    expect(fixture.componentInstance.file()).toBeNull();
    expect(el.querySelector('#file-error')?.textContent).toContain(TEX_WRONG_TYPE.message);

    dz.handleFiles([new File(['\\section{Experience}'], 'cv.tex')]);
    fixture.detectChanges();
    expect(fixture.componentInstance.file()?.name).toBe('cv.tex');
    expect(el.querySelector('[data-testid="file-preview"]')?.textContent).toContain('LaTeX');
  });
});
