import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { axe } from 'jest-axe';
import { of } from 'rxjs';

import { ApiService } from '../../core/api.service';
import { JobHandoffService } from '../../core/job-handoff.service';
import { ExtensionBridge } from '../../core/jobs/extension-bridge.service';
import { JobsApiService } from '../../core/jobs/jobs-api.service';
import { ExtensionReply, ExtensionRequest, JobStepRequest } from '../../core/jobs/jobs.models';
import { JobsStore } from '../../core/jobs/jobs.store';
import { makeFile, makeOptions } from '../../testing/fixtures';
import { PLAN, foundItem, judged } from '../../testing/jobs-fixtures';
import { JobsPage } from './jobs.page';

describe('JobsPage', () => {
  let fixture: ComponentFixture<JobsPage>;
  let el: HTMLElement;
  let store: JobsStore;
  let installed: boolean;
  let collected: ExtensionReply[];
  const q = (id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`);
  const stable = async () => {
    for (let i = 0; i < 5; i++) await fixture.whenStable();
  };
  const click = async (id: string) => {
    (q(id)!.querySelector<HTMLElement>('input') ?? q(id)!).click();
    await stable();
  };

  async function create(options = makeOptions()): Promise<void> {
    const send = async (r: ExtensionRequest): Promise<ExtensionReply | null> => {
      if (!installed) return null;
      if (r.type === 'PING') return { type: 'PONG', version: '1', privateAllowed: true };
      if (r.type === 'CHECK_ACCESS') return { type: 'ACCESS', allowed: r.boards };
      if (r.type === 'OPEN') return { type: 'OPENED', deadline: Date.now() + 300_000 };
      return (r.type === 'COLLECT' && collected.shift()) || { type: 'CLOSED', reason: 'TIME_UP' };
    };
    TestBed.configureTestingModule({
      imports: [JobsPage],
      providers: [
        provideRouter([]),
        { provide: ApiService, useValue: { getOptions: () => of(options) } },
        { provide: JobsApiService, useValue: { plan: () => of(PLAN), boards: () => of(PLAN.boards), step: (r: JobStepRequest) => of(judged(r, { type: 'SCROLL' })) } },
        { provide: ExtensionBridge, useValue: { send } },
      ],
    });
    store = TestBed.inject(JobsStore);
    fixture = TestBed.createComponent(JobsPage);
    el = fixture.nativeElement;
    await stable();
  }

  async function toBoards(): Promise<void> {
    store.setCvFile(makeFile('cv.pdf'));
    await click('jobs-consent');
    await click('jobs-suggest');
    await click('jobs-to-boards');
  }

  beforeEach(() => {
    installed = true;
    collected = [{ type: 'ITEMS', items: [foundItem('a')], atEnd: false, hasNextPage: true }];
  });
  afterEach(() => store.reset());

  it('goes from CV to results and sends a job to Match with the CV', async () => {
    await create();
    expect((q('jobs-suggest') as HTMLButtonElement).disabled).toBe(true);
    expect(await axe(el)).toHaveNoViolations();
    await toBoards();
    expect((q('jobs-start') as HTMLButtonElement).disabled).toBe(true);
    await click('board-WUZZUF');
    expect(await axe(el)).toHaveNoViolations();
    await click('jobs-start');
    expect(q('session-WUZZUF-AD')!.textContent).toContain('1 found');
    const job = q('job')!;
    expect(job.textContent).toContain('Strong fit');
    expect(job.getAttribute('aria-current')).toBe('true');
    const detail = q('job-detail')!;
    expect(detail.textContent).toContain('Why it fits you');
    expect(detail.textContent).toContain('We need Java');
    expect(detail.querySelector('a')!.getAttribute('href')).toBe('https://wuzzuf.net/jobs/p/a');
    expect(await axe(el)).toHaveNoViolations();

    const nav = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    await click('job-match');
    expect(nav).toHaveBeenCalledWith('/');
    const handoff = TestBed.inject(JobHandoffService);
    expect(handoff.takeCv()?.name).toBe('cv.pdf');
    expect(handoff.take()).toContain('We need Java for a');
    await click('job-power');
    expect(nav).toHaveBeenCalledWith('/power');
    expect(handoff.takeCv()).toBeNull();
  });

  it('keeps the open job while more jobs arrive, and filters by fit', async () => {
    collected = [{ type: 'ITEMS', items: [foundItem('a'), foundItem('b')], atEnd: false, hasNextPage: true }];
    await create();
    await toBoards();
    await click('board-WUZZUF');
    await click('jobs-start');
    const jobs = () => [...el.querySelectorAll<HTMLElement>('[data-testid="job"]')];
    jobs()[1].click();
    await stable();
    expect(q('job-detail')!.querySelector('h3')!.textContent).toBe('Job b');
    expect(jobs()[1].getAttribute('aria-current')).toBe('true');
    expect(q('fit-ALL')!.textContent).toContain('All 2');
    expect(q('fit-NO_FIT')).toBeNull();
    await click('fit-STRONG_FIT');
    expect(jobs()).toHaveLength(2);
    expect(q('job-detail')!.querySelector('h3')!.textContent).toBe('Job b');
  });

  it('downloads the filtered jobs as an Excel file', async () => {
    collected = [{ type: 'ITEMS', items: [foundItem('a'), foundItem('b')], atEnd: false, hasNextPage: true }];
    await create();
    await toBoards();
    await click('board-WUZZUF');
    await click('jobs-start');
    expect(q('jobs-download')!.textContent).toContain('Download Excel (2)');
    let saved: Blob | undefined;
    let name = '';
    URL.createObjectURL = jest.fn((b: Blob) => ((saved = b), 'blob:x')) as typeof URL.createObjectURL;
    URL.revokeObjectURL = jest.fn();
    const clicked = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      name = this.download;
    });
    await click('jobs-download');
    clicked.mockRestore();
    expect(name).toMatch(/^cvfit-jobs-\d{4}-\d\d-\d\d\.xlsx$/);
    expect(saved!.size).toBeGreaterThan(1000);
    fixture.componentInstance.boardFilter.set('INDEED');
    await stable();
    expect((q('jobs-download') as HTMLButtonElement).disabled).toBe(true);
  });

  it('searches in the chosen time range and marks jobs without a date', async () => {
    await create();
    store.setCvFile(makeFile('cv.pdf'));
    await click('jobs-consent');
    await click('jobs-suggest');
    const range = q('jobs-days') as HTMLSelectElement;
    expect(range.selectedOptions[0].textContent).toBe('Last 3 months');
    range.value = '7';
    range.dispatchEvent(new Event('change'));
    await stable();
    expect(store.days()).toBe(7);
    expect(await axe(el)).toHaveNoViolations();
    await click('jobs-to-boards');
    await click('board-WUZZUF');
    expect(fixture.componentInstance.links()[0].url).toContain('within_1_week');
    await click('jobs-start');
    expect(q('job')!.textContent).toContain('Wuzzuf, no date shown');
  });

  it('goes from typed titles to a plain list, without a CV or consent', async () => {
    await create([]);
    await click('mode-TITLES');
    expect(q('jobs-consent')).toBeNull();
    const input = q('jobs-term') as HTMLInputElement;
    input.value = 'Java developer';
    input.dispatchEvent(new Event('blur'));
    await stable();
    expect(await axe(el)).toHaveNoViolations();
    await click('jobs-use-titles');
    expect(q('jobs-step-boards')).not.toBeNull();
    expect(el.textContent).toContain('only to the job boards you choose');
    await click('board-WUZZUF');
    await click('jobs-start');
    expect(q('job')!.textContent).not.toContain('Not checked');
    expect(q('fit-ALL')).toBeNull();
    expect(q('jobs-unjudged')).not.toBeNull();
    expect(q('job-detail')!.querySelector('.why')).toBeNull();
    expect(await axe(el)).toHaveNoViolations();
  });

  it('shows who posted a post, and offers a search when it has no link', async () => {
    collected = [{ type: 'ITEMS', items: [foundItem('p', {
      type: 'POST', title: 'Hiring Now: .NET Developers', author: '.Net Developers Egypt', text: 'Hiring Now: .NET Developers', company: null, place: null, date: '2 days ago',
      url: 'https://www.facebook.com/search/posts/?q=Hiring',
    })], atEnd: false, hasNextPage: true }];
    await create([]);
    await click('mode-TITLES');
    const input = q('jobs-term') as HTMLInputElement;
    input.value = '.NET developer';
    input.dispatchEvent(new Event('blur'));
    await stable();
    await click('jobs-use-titles');
    await click('board-WUZZUF');
    await click('jobs-start');
    expect(q('job')!.textContent).toMatch(/Hiring Now: \.NET Developers\s*Posted by \.Net Developers Egypt\s*Wuzzuf, 2 days ago/);
    expect(q('job-detail')!.textContent).toContain('Find on');
  });

  it('warns before using an account, and shows assisted mode', async () => {
    await create();
    await toBoards();
    await click('board-LINKEDIN');
    expect(el.textContent).toContain('You search and scroll in the window');
    const mode = q('mode-LINKEDIN') as HTMLSelectElement;
    mode.value = 'OWN_ACCOUNT';
    mode.dispatchEvent(new Event('change'));
    await stable();
    expect(q('jobs-problem')!.textContent).toContain('account warning');
    expect((q('account-LINKEDIN')!.querySelector('input') as HTMLInputElement).checked).toBe(false);
    await click('account-LINKEDIN');
    expect((q('jobs-start') as HTMLButtonElement).disabled).toBe(false);
  });

  it('gives plain search links when the extension is missing', async () => {
    installed = false;
    await create();
    await toBoards();
    await click('board-WUZZUF');
    expect(q('jobs-no-extension')!.querySelectorAll('a')).toHaveLength(2);
    expect((q('jobs-start') as HTMLButtonElement).disabled).toBe(true);
  });

  it('explains when no hosted AI is available', async () => {
    await create(makeOptions().filter((o) => o.kind === 'MANUAL'));
    expect(q('jobs-no-option')).not.toBeNull();
  });
});
