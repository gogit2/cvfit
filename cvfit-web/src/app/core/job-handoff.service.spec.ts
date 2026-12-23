import { JobHandoffService } from './job-handoff.service';

describe('JobHandoffService', () => {
  it('gives the job description once, then nothing', () => {
    const s = new JobHandoffService();
    expect(s.take()).toBeNull();
    s.set('job text');
    expect(s.take()).toBe('job text');
    expect(s.take()).toBeNull();
  });
});
