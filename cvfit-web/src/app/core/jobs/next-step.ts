import { AgentStep } from './jobs.models';

export const MAX_STEPS = 60;
export const MAX_PAGES = 15;

/** Next step without an AI, same rules as the backend's StepValidator: scroll, next page, next search, stop. */
export function nextStep(s: { steps: number; pages: number; used: readonly number[]; terms: number; atEnd: boolean; hasNextPage: boolean }): AgentStep {
  if (s.steps >= MAX_STEPS) return { type: 'STOP' };
  if (!s.atEnd) return { type: 'SCROLL' };
  if (s.hasNextPage && s.pages < MAX_PAGES) return { type: 'NEXT_PAGE' };
  for (let i = 0; i < s.terms; i++) if (!s.used.includes(i)) return { type: 'SEARCH', termIndex: i };
  return { type: 'STOP' };
}
