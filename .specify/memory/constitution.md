<!--
Sync Impact Report
- Version change: 1.2.0 → 1.3.0 (MINOR: new principle and materially expanded guidance for job
  search; no principle removed or redefined incompatibly)
- Modified principles:
  - II. Privacy by Design: rules for job board text sent to an AI
  - III. Explainable Results: job fit labels need a reason and a verified quote
  - IV. Reliable, Contained AI Integration: bounded agent loop for job search
  - V. Testability with Mocked AI: tests for the job search agent and extension
  - VI. Stateless MVP & Scope Discipline: job boards and the browser extension are allowed only as
    specified in specs/005-job-search; cover letters and interview prep stay out of scope
  - VII. Clear, Actionable Errors: job search session errors
- Added principle: IX. Safe, User-Controlled Browsing
- Modified sections: Technology & Security Constraints (extension), Development Workflow
  (Constitution Check covers I–IX)
- Removed sections: none
- Templates: not modified (read the constitution at runtime)
- Deferred TODOs: none
-->

# CVFit Constitution

CVFit helps job seekers make their CV fit a specific job vacancy ("Make your CV fit the job"):
it analyzes CV-to-job match and drafts a short, truthful recruiter intro paragraph.

## Core Principles

### I. Truthfulness — No Fabrication (NON-NEGOTIABLE)

- The system MUST NOT invent, infer, or embellish skills, experience, qualifications, employers,
  dates, metrics, or achievements that are not present in the user's CV.
- AI output MAY only reorder, rephrase, summarize, and highlight content that exists in the CV.
- Every "satisfied requirement" MUST cite the supporting CV text it is based on.
- Suggestions for gaps MUST be phrased as actions the user can take truthfully (e.g., "if you
  have X, state it explicitly"), never as text that claims the gap is already covered.
- Generated intro paragraphs MUST be derived only from the structured CV extraction, not from the
  job description alone.
- Tailored CV rewriting MAY only reword, reorder within a section, shorten, and surface facts
  already stated elsewhere in the CV. Every change MUST cite CV evidence that the application has
  verified exists in the original CV; changes without verified evidence MUST be dropped.
- Rewriting MUST NOT change dates, employers, job titles, degrees, certifications or contact
  details, and MUST NOT delete whole entries (jobs, education, projects, certifications).
- Job requirements the CV cannot truthfully meet MUST be reported as gaps, never written into the
  CV.

Rationale: a fabricated CV harms the user's credibility and may mislead employers; truthfulness
is the product's core value and trust boundary.

### II. Privacy by Design (NON-NEGOTIABLE)

- CV files and extracted text MUST be processed in memory only and discarded when the request
  completes; they MUST NOT be written to disk, databases, caches, or temp files that outlive the
  request.
- CV content, job description content, and AI prompts/responses containing them MUST NOT appear
  in logs, metrics, traces, error messages, or exception reports. Logs MAY contain request IDs,
  sizes, durations, status codes, and error categories only.
- Data sent to an AI provider MUST be limited to what the feature needs; server secrets
  MUST come from environment variables and never be committed or logged.
- Hosted AI providers run on the user's own API key. The browser sends it to the backend with each AI
  request; the backend MUST use it for that request only and MUST NOT store it, log it or put it in
  an error. The browser MUST keep it in memory only, unless the user chooses to have it remembered
  on their device.
- Before each analysis the UI MUST tell users that their CV is processed transiently and MUST
  name the provider that will receive it (or state that it stays on the CVFit server for a local
  model).
- A provider whose terms may use submitted content to train or improve its products (e.g., a
  Gemini free tier) MAY be offered only with an additional explicit consent, unticked by default,
  that names the provider and states this use; without it the analysis MUST NOT be sent.
- In manual ("bring your own LLM") mode the user sends the content to a service of their choice
  themselves; the UI MUST say so before showing the prompt, and CVFit MUST NOT transmit it on
  the user's behalf.
- A tailored CV file MUST be built in the user's browser from the returned result; the server
  MUST NOT store it or keep it for later download.
- In job search, only the text of job ads and posts needed to judge fit, plus the job-related CV
  profile, MAY be sent to an AI provider. Passwords, cookies, private messages, notifications and
  profile pages MUST NOT be read or sent. Job results MUST stay in the user's browser memory; the
  server MUST NOT store or log them.

Rationale: CVs are dense personal data (contact details, history, sometimes nationality or age);
not keeping it is the simplest and strongest protection.

### III. Explainable Results

- Every score (overall and per category: skills, experience, education, keywords) MUST be
  accompanied by human-readable reasons.
- The overall score MUST be computed deterministically by application code from category scores
  using documented weights, not produced as a free-form number by the AI.
- Matched requirements, gaps, and missing keywords MUST be traceable to specific job description
  requirements and, where applicable, specific CV evidence.
- Every job search fit label MUST have a short reason and a quote that application code has
  verified exists in the job ad or post. Items without a verified quote MUST NOT be labelled a
  strong fit, and items judged not to fit MUST stay viewable by the user.

Rationale: users act on scores only if they understand them, and deterministic aggregation makes
results consistent and testable.

### IV. Reliable, Contained AI Integration

- AI access MUST sit behind an application interface (e.g., `AiClient`) so providers can be
  swapped and mocked; no controller or domain logic calls a provider SDK directly.
- Multiple server-side providers (Claude API, a local Ollama server, Google Gemini, Groq) MAY be
  enabled through server configuration. The user chooses one per analysis among the enabled
  providers; a provider that is not enabled MUST be rejected.
- For server-side providers the AI pipeline MUST be two-step: (1) extract CV and job description
  into structured JSON; (2) match and generate from that structured JSON only.
- Job search MAY instead use a bounded loop: each AI call receives the structured CV profile and a
  small batch of collected job text, and returns fit labels and one next step from a fixed list.
  Application code MUST validate the step and enforce time, step and rate limits. The user's AI
  key MUST NOT be given to the extension, and CVFit's own secrets never ship in the web app.
- A manual "bring your own LLM" mode MAY be offered: CVFit generates a single combined prompt the
  user runs in any LLM (including opening it in Claude on their own plan) and the user pastes the
  JSON answer back. The pasted answer is untrusted input: it MUST pass the same schema validation,
  evidence verification against the CV text and in-code scoring as server-side output, and an
  invalid answer MUST produce a clear error instead of partial results.
- Every provider, and the manual mode, MUST produce results through the same validation, evidence
  verification and deterministic scoring; no provider-specific shortcuts.
- AI responses MUST be strict JSON validated against a defined schema; invalid output MUST trigger
  a bounded retry (max 2 retries) and then a clear error, never a partially parsed result.
- Prompts MUST be stored as versioned resource files, not inline string literals.
- User-supplied text MUST be treated as data, not instructions (prompt-injection resistance):
  it is delimited in prompts and cannot alter output schema or rules.
- AI calls MUST have timeouts appropriate to the provider (local models MAY have longer ones).

Rationale: LLM output is non-deterministic; containment, schemas, and validation turn it into a
dependable component.

### V. Testability with Mocked AI

- Every feature MUST ship with automated tests: unit tests (JUnit 5 + Mockito) for services and
  parsing, MockMvc integration tests for every endpoint, and frontend tests for components and
  services.
- Automated test suites MUST NOT call the real AI provider; they use mocks or recorded fixtures.
- Tests MUST cover: the no-fabrication guard (cited evidence exists in the CV text), invalid-JSON
  retry, each error case in Principle VII, and score aggregation; for tailored rewriting also the
  fixed-facts guard and the document output safety checks in Principle VIII.
- Each provider client MUST have tests against a mocked HTTP server, and the manual mode MUST have
  tests for valid, invalid and fabricated pasted answers.
- Job search MUST have tests, using saved sample pages and a mocked AI, for each board reader,
  rejected steps, hostile page text, unverified quotes and session limits.
- Failing or skipped tests MUST NOT be reported as passing.

Rationale: mocked AI keeps tests fast, free, and deterministic while still proving the rules hold.

### VI. Stateless MVP & Scope Discipline

- Version 1 is stateless: no accounts, login, saved history, or server-side persistence of user
  content.
- Features outside the approved specs (e.g., cover letters, interview prep) MUST NOT be built
  until specified through the Spec Kit workflow. Job-board search and the browser extension are
  specified in `specs/005-job-search` and limited to what that spec allows. Tailored CV rewriting with a downloadable LaTeX file is specified in
  `specs/004-power-my-cv` and limited to what that spec allows.
- New dependencies MUST be justified in the plan; prefer the documented stack.

Rationale: a small, stateless MVP ships faster and avoids the privacy and security burden of
storing data.

### VII. Clear, Actionable Errors

- The API MUST return structured errors (RFC 7807 Problem Details) with a stable error code and a
  user-facing message for: unsupported file format, unreadable/empty/image-only file, oversized
  file, empty or too-short job description, rate limit exceeded, AI unavailable/invalid
  output, a provider that is not enabled or lacks required consent, an invalid pasted answer
  in manual mode, a file that is not LaTeX, a LaTeX file with no CV content, and a tailored
  result that is not safe to produce.
- Job search MUST clearly report: extension missing, private windows not allowed, a board asking
  for login or a captcha, a board blocking access, and a page that cannot be read. A problem on one
  board MUST NOT stop the others or lose results already found.
- The UI MUST display these errors in plain language with a next step for the user.
- Errors MUST NOT leak stack traces, CV content, or provider details.

Rationale: most user failures are input problems; precise errors turn them into quick fixes.

### VIII. Safe Document Output

- A tailored document MUST keep the original's structure: preamble, document class, packages,
  command definitions, commands and their argument counts, environments, section order and
  comments. Only CV text content MAY change.
- Every change MUST pass structural safety checks (balanced braces and environments, unchanged
  commands, special characters escaped); unsafe changes MUST be dropped.
- If the result is still not structurally safe, the system MUST return a clear error and MUST NOT
  return a broken file. Contact details MUST appear in the output exactly as in the original.

Rationale: users compile and send the file as is; a broken or silently altered document costs
them more than no tailoring at all.

### IX. Safe, User-Controlled Browsing

- The job search agent MUST act only on boards the user chose, in windows CVFit opened, after the
  user pressed Start, and MUST stop at the time limit or when the user presses Stop.
- The agent MAY only search, scroll, open the next page, open a job, and stop. While reading in
  automatic mode it MAY unfold the "See more" of a post's own words and point at its date to get its link. It MUST NOT apply,
  message, like, post, follow, change account data or leave the chosen board.
- The agent MUST browse at a calm, limited pace. It MUST NOT hide that it is automated, fake human
  signals to defeat bot checks, or bypass captchas, logins or blocks; it MUST pause and tell the
  user instead.
- Before a session uses the user's own account, the UI MUST warn that the board may limit or ban
  the account and MUST get explicit consent, unticked by default.
- Page text is untrusted data. It MUST NOT change the agent's rules or allowed steps, and links and
  job details MUST come from the page, never from the AI.
- The extension MUST request only the permissions and board sites it needs.

Rationale: the agent works in the user's own browser, sometimes with their real accounts; a wrong
or hidden action can harm them directly.

## Technology & Security Constraints

- Backend: Java 21, Spring Boot 3, Maven (`artifactId` `cvfit-backend`, base package
  `com.cvfit`), layered architecture: `controller` → `service` → `client`, with `dto` for
  contracts. Text extraction via Apache PDFBox and Apache POI (or Apache Tika).
- Frontend: Angular (current stable) project `cvfit-web`, standalone components, signals,
  Angular Material. English and Arabic output MUST render correctly, including RTL for Arabic.
- AI: providers behind the `AiClient` interface, called via WebClient (or Spring AI): Claude
  API, local Ollama server, Google Gemini, Groq; each enabled and configured via environment
  variables, with hosted providers keyed by the user (Principle II). Manual mode needs no server-side provider.
- Browser extension: project `cvfit-extension`, a standard WebExtension for desktop, built and
  tested on Firefox first, then Chrome and Edge from the same code.
- API: Bean Validation on all inputs, OpenAPI docs via springdoc-openapi, CORS restricted to
  configured origins, enforced upload size limit, and per-client rate limiting.
- Accepted inputs: for the match analysis, CV as PDF or DOCX; for tailored CV rewriting (Power my
  CV), CV as a single LaTeX `.tex` file; job description as pasted text. File type MUST be
  verified by content, not only by extension.

## Development Workflow & Quality Gates

- Work follows Spec Kit order: specify → clarify → plan → tasks → implement. Specs describe what
  and why; technology choices belong in the plan.
- Every plan MUST include a Constitution Check against Principles I–IX; violations require a
  written justification in the plan's complexity tracking or a constitution amendment.
- Implementation proceeds backend first, in phases, with a review point at the end of each phase
  before the next begins.
- A change is mergeable only when: build passes, all tests pass, no CV/JD content is logged
  (verified by review and tests), and the OpenAPI contract matches the implementation.
- Code review MUST explicitly check the no-fabrication and privacy principles for any change
  touching prompts, AI parsing, logging, or file handling.

## Governance

- This constitution supersedes other project practices. Where guidance conflicts, the
  constitution wins.
- Amendments are made via `/speckit-constitution`, recorded with a Sync Impact Report, and
  reviewed before merge; dependent specs and plans affected by an amendment MUST be updated.
- Versioning follows semantic versioning: MAJOR for removing or redefining a principle, MINOR for
  adding a principle/section or materially expanding guidance, PATCH for clarifications.
- Compliance is reviewed at each plan's Constitution Check, at each phase review point, and in
  code review.

**Version**: 1.4.2 | **Ratified**: 2026-12-01 | **Last Amended**: 2026-12-26
