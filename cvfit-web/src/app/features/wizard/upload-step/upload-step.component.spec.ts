import { ComponentFixture, TestBed } from '@angular/core/testing';
import { axe } from 'jest-axe';

import { UploadStepComponent } from './upload-step.component';
import { AnalysisStore } from '../../../core/analysis.store';
import { ApiService } from '../../../core/api.service';
import { ERROR_MESSAGES } from '../../../core/error-messages';
import { MAX_FILE_BYTES } from '../../../core/input-validation';
import { makeFile } from '../../../testing/fixtures';

/** Migrated from the 001 input-form spec (file picker rules); the drop zone has its own spec. */
describe('UploadStepComponent', () => {
  let fixture: ComponentFixture<UploadStepComponent>;
  let el: HTMLElement;
  let store: AnalysisStore;

  async function selectFile(file: File): Promise<void> {
    const input = el.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
    await fixture.whenStable();
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: {} }] });
    store = TestBed.inject(AnalysisStore);
    fixture = TestBed.createComponent(UploadStepComponent);
    el = fixture.nativeElement;
    await fixture.whenStable();
  });

  it('has the step heading and test hook, and accepts only .pdf and .docx', () => {
    expect(el.querySelector('[data-testid="step-upload"] h2')!.textContent).toContain('Upload your CV');
    expect(el.querySelector('input[type="file"]')!.getAttribute('accept')).toBe('.pdf,.docx');
  });

  it('stores a valid file and shows its preview', async () => {
    await selectFile(makeFile('cv.pdf'));
    expect(store.cvFile()!.name).toBe('cv.pdf');
    expect(el.querySelector('[data-testid="file-preview"]')!.textContent).toContain('cv.pdf');
  });

  it('shows a message for a file over 5 MB and stores nothing', async () => {
    await selectFile(makeFile('big.pdf', MAX_FILE_BYTES + 1));
    expect(el.querySelector('#file-error')!.textContent).toContain(ERROR_MESSAGES.FILE_TOO_LARGE.message);
    expect(store.cvFile()).toBeNull();
  });

  it('accepts a file of exactly 5 MB', async () => {
    await selectFile(makeFile('ok.pdf', MAX_FILE_BYTES));
    expect(el.querySelector('#file-error')).toBeNull();
    expect(store.cvFile()).not.toBeNull();
  });

  it('shows a message for a wrong extension', async () => {
    await selectFile(makeFile('cv.txt', 100, 'text/plain'));
    expect(el.querySelector('#file-error')!.textContent).toContain(ERROR_MESSAGES.UNSUPPORTED_FORMAT.message);
    expect(store.cvFile()).toBeNull();
  });

  it('keeps the selected file when the step is reopened', async () => {
    await selectFile(makeFile('cv.pdf'));
    const again = TestBed.createComponent(UploadStepComponent);
    await again.whenStable();
    expect(again.nativeElement.querySelector('[data-testid="file-preview"]').textContent).toContain('cv.pdf');
  });

  it('has no axe violations', async () => {
    expect(await axe(el)).toHaveNoViolations();
  });
});
