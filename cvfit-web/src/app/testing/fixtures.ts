import { AnalysisOption, AnalysisResult, IntroParagraph, ManualPrompt } from '../core/api.models';

/** Test fixtures shaped exactly like contracts/openapi.yaml responses. Not used by the app. */
export function makeResult(overrides: Partial<AnalysisResult> = {}): AnalysisResult {
  return {
    overallScore: 72,
    capApplied: true,
    capReason: 'Must-have requirement R2 (5+ years Java) has no supporting evidence.',
    breakdown: [
      { category: 'SKILLS', score: 80, weight: 0.4, assessed: true, reasons: ['Strong Spring Boot evidence.'] },
      { category: 'EXPERIENCE', score: 60, weight: 0.3, assessed: true, reasons: ['3 years of backend work.'] },
      { category: 'EDUCATION', score: null, weight: 0.1, assessed: false, reasons: ['The job states no education requirement.'] },
      { category: 'KEYWORDS', score: 70, weight: 0.2, assessed: true, reasons: ['7 of 10 keywords found.'] },
    ],
    matched: [
      {
        requirementId: 'R1',
        requirement: 'Experience with Spring Boot',
        priority: 'MUST',
        status: 'MET',
        cvEvidence: 'Built microservices with Spring Boot 3',
      },
      {
        requirementId: 'R3',
        requirement: 'Arabic communication',
        priority: 'NICE',
        status: 'PARTIAL',
        cvEvidence: 'اللغة العربية: جيد',
      },
    ],
    gaps: [
      { requirementId: 'R2', requirement: '5+ years of Java', priority: 'MUST', note: 'CV shows 3 years.' },
    ],
    suggestions: [
      { type: 'REORDER', text: 'Move your Spring Boot project to the top.', relatedRequirementId: 'R1' },
      { type: 'ADD_IF_TRUE', text: 'Mention Kubernetes if you have used it.', relatedRequirementId: null },
    ],
    missingKeywords: ['Kubernetes', 'Kafka'],
    intro: makeIntro(),
    candidateProfile: {
      headline: 'Backend engineer',
      totalYearsExperience: 3,
      skills: [{ name: 'Spring Boot', evidence: 'Built microservices with Spring Boot 3' }],
      experience: [{ title: 'Engineer', organization: 'Acme', start: '2022', end: null, highlights: [] }],
      education: [],
      certifications: [],
      languages: ['English', 'Arabic'],
    },
    jobProfile: {
      title: 'Senior Java Engineer',
      seniority: 'SENIOR',
      requirements: [
        { id: 'R1', text: 'Experience with Spring Boot', category: 'SKILLS', priority: 'MUST' },
        { id: 'R2', text: '5+ years of Java', category: 'EXPERIENCE', priority: 'MUST' },
        { id: 'R3', text: 'Arabic communication', category: 'SKILLS', priority: 'NICE' },
      ],
      keywords: [{ term: 'Kubernetes', variants: ['k8s'] }],
    },
    option: 'CLAUDE',
    unverifiedCitations: 0,
    ...overrides,
  };
}

export function makeIntro(overrides: Partial<IntroParagraph> = {}): IntroParagraph {
  return {
    text: 'Backend engineer with 3 years of Spring Boot.\nI build reliable microservices.',
    options: { tone: 'FORMAL', lines: 2, language: 'EN', format: 'EMAIL_OPENER' },
    ...overrides,
  };
}

export function makeFile(name = 'cv.pdf', size = 1024, type = 'application/pdf'): File {
  const file = new File(['%PDF-1.4 test'], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

export function validJobDescription(length = 150): string {
  return 'a'.repeat(length);
}

export function makeOption(overrides: Partial<AnalysisOption> = {}): AnalysisOption {
  return {
    id: 'CLAUDE',
    name: 'Claude',
    description: 'Analyzed by Anthropic (Claude).',
    kind: 'SERVER',
    recipient: 'Anthropic (Claude)',
    requiresTrainingConsent: false,
    available: true,
    unavailableReason: null,
    isDefault: false,
    ...overrides,
  };
}

/** A typical options list: Claude (default), Local (unavailable), Gemini (training consent), Groq, manual options. */
export function makeOptions(): AnalysisOption[] {
  return [
    makeOption({ isDefault: true }),
    makeOption({
      id: 'LOCAL',
      name: 'Local model',
      description: 'Stays on the CVFit server; may be slower.',
      recipient: 'the CVFit server',
      available: false,
      unavailableReason: 'The local model is not responding.',
    }),
    makeOption({
      id: 'GEMINI',
      name: 'Google Gemini',
      description: 'Analyzed by Google (Gemini free tier).',
      recipient: 'Google (Gemini)',
      requiresTrainingConsent: true,
    }),
    makeOption({
      id: 'GROQ',
      name: 'Groq',
      description: 'Analyzed by an open AI model on Groq.',
      recipient: 'Groq',
    }),
    makeOption({
      id: 'MANUAL',
      name: 'Use your own AI',
      description: 'Copy a prompt into any AI chat and paste the answer back.',
      kind: 'MANUAL',
      recipient: 'your own AI service',
    }),
    makeOption({
      id: 'OPEN_IN_CLAUDE',
      name: 'Open in Claude',
      description: 'Open Claude on your own plan with the prompt ready.',
      kind: 'MANUAL',
      recipient: 'your own AI service',
    }),
  ];
}

export function makeManualPrompt(overrides: Partial<ManualPrompt> = {}): ManualPrompt {
  const prompt = 'Compare this CV with this job and return JSON only. <cv>…</cv> <job>…</job>';
  return {
    prompt,
    cvText: 'Backend engineer. Built microservices with Spring Boot 3. [email removed]',
    introOptions: { tone: 'FORMAL', lines: 4, language: 'EN', format: 'EMAIL_OPENER' },
    claudeDesktopUrl: `claude://claude.ai/new?q=${encodeURIComponent(prompt)}`,
    claudeWebUrl: 'https://claude.ai/new',
    promptChars: prompt.length,
    ...overrides,
  };
}
