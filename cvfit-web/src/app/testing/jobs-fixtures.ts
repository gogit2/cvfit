import { FoundItem, JobStepRequest, JobStepResult, SearchPlan } from '../core/jobs/jobs.models';

export const PLAN: SearchPlan = {
  profile: { headline: 'Backend engineer', totalYearsExperience: 4, skills: ['Java'], titles: ['Backend Engineer'], languages: ['English'] },
  searchTerms: ['java developer', 'backend engineer'],
  boards: [
    { board: 'WUZZUF', supportsAds: true, supportsPosts: false, automatic: true },
    { board: 'INDEED', supportsAds: true, supportsPosts: false, automatic: true },
    { board: 'LINKEDIN', supportsAds: true, supportsPosts: true, automatic: false },
  ],
};

export const foundItem = (id: string, over: Partial<FoundItem> = {}): FoundItem => ({
  id, type: 'AD', title: `Job ${id}`, company: 'Acme', place: 'Cairo', date: null, text: `We need Java for ${id}`,
  url: `https://wuzzuf.net/jobs/p/${id}`, full: false, ...over,
});

/** Answers like the backend: every job a strong fit, then the given next step. */
export const judged = (r: JobStepRequest, nextStep: JobStepResult['nextStep']): JobStepResult => ({
  judgements: r.items.map((i) => ({ itemId: i.id, label: 'STRONG_FIT', reason: 'Asks for Java.', quote: 'We need Java', quoteVerified: true })),
  nextStep,
});
