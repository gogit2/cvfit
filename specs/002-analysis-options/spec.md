# Feature Specification: Analysis Options (Choose How Your CV Is Analyzed)

**Feature Branch**: `002-analysis-options`

**Created**: 2026-12-02

**Status**: Draft

**Input**: User description: "Let the user choose how their CV is analyzed, per analysis, among
options the server has enabled: 1) Claude (hosted, existing), 2) Local model on the CVFit server
(existing Ollama), 3) Google Gemini (new; may use a free tier — if the provider may use content to
improve its products, the user must tick an extra explicit consent naming the provider), 4) 'Use
your own AI': CVFit shows one ready-made prompt to copy into any AI chat; the user pastes the AI's
answer back and CVFit shows the normal results, 5) 'Open in Claude': same as 4 but with a button
that opens Claude on the user's own plan with the prompt ready. The selected option is named
before submission. Pasted answers that are invalid or cite text not in the CV must be rejected or
corrected, never shown as is. Out of scope for now: uploading the answer as a file or sharing a
link."

## Clarifications

### Session 2026-12-02

- Q: In manual modes, where is the text read out of the uploaded CV file? → A: On the CVFit server,
  as today (temporary, never stored or logged); the notice says CVFit reads the file and the user
  sends the prompt to their AI themselves.
- Q: Should the form show, before submitting, that an enabled server-side option is currently not
  working? → A: Yes. A status check runs when the form loads; unavailable options are greyed out
  and labelled "currently unavailable"; failures after submission are still handled.
- Q: Should CVFit remove obvious contact details from the CV text before it is sent to any AI or
  put in the copy-paste prompt? → A: Yes, always, for every option: email addresses, phone numbers
  and profile/URL links are removed, and the notice says so.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Choose which AI analyzes my CV (Priority: P1)

Before analyzing, the job seeker sees the analysis options this CVFit installation offers (for
example "Claude", "Local model (stays on the CVFit server)", "Google Gemini") with a one-line
description of each, picks one, and runs the analysis as today. The results look and behave
exactly as with the existing analysis.

**Why this priority**: It is the foundation for every other option and gives users control over
who processes their CV; it reuses the existing analysis end to end.

**Independent Test**: With two server-side options enabled, run the same CV and job description
once with each; both produce complete results in the same format, and the option used is shown
on the results.

**Acceptance Scenarios**:

1. **Given** the server has enabled Claude and the local model, **When** the user opens the form,
   **Then** exactly those two options are offered, each with a short description, and one is
   preselected.
2. **Given** an option is selected, **When** the user looks at the consent area, **Then** the
   notice names the provider that will receive the CV (or states that the CV stays on the CVFit
   server for the local model).
3. **Given** the user selects an option and submits, **When** the analysis completes, **Then** the
   results show which option produced them.
4. **Given** a request names an option that the server has not enabled, **When** it is submitted,
   **Then** it is rejected with a clear message and nothing is sent to any provider.
5. **Given** an enabled server-side option is not working when the form loads (e.g., the local
   model's server is stopped), **When** the user views the options, **Then** that option is greyed
   out, labelled "currently unavailable", cannot be selected, and another available option is
   preselected.
6. **Given** the selected option becomes unavailable after the form loaded, **When** the analysis fails, **Then**
   the message says which option failed and suggests choosing another option.

---

### User Story 2 - Use my own AI by copying a prompt (Priority: P2)

A job seeker who prefers their own AI subscription (or has no other option available) chooses
"Use your own AI". After uploading the CV, pasting the job description and agreeing to the notice,
CVFit shows a single ready-made prompt with a Copy button and clear steps. The user pastes it into
any AI chat, copies the AI's answer, pastes it back into CVFit, and gets the normal results:
scores with reasons, verified evidence, gaps, suggestions, missing keywords and the intro
paragraph.

**Why this priority**: It works for anyone, at no cost to the CVFit operator, and keeps the user in
control of where their CV goes; it is the second most valuable option after the server-side ones.

**Independent Test**: Choose "Use your own AI", copy the prompt, obtain a correct answer (or use a
known-good sample answer), paste it back and confirm full results appear; paste an invalid answer
and confirm a clear error appears instead.

**Acceptance Scenarios**:

1. **Given** "Use your own AI" is selected, **When** the user views the notice, **Then** it states
   that CVFit reads the file only to build the prompt (nothing stored), that the user will send the
   prompt to an AI service of their own choice themselves, and that CVFit does not send it to any
   AI.
2. **Given** a readable CV, a valid job description and consent, **When** the user continues,
   **Then** CVFit shows one prompt containing everything the AI needs, a Copy button, and numbered
   instructions ("copy, paste into your AI, copy its full answer, paste it below").
3. **Given** the user pastes a complete, valid answer, **When** they submit it, **Then** the normal
   results are shown, computed by CVFit's own scoring rules.
4. **Given** the pasted answer cites CV text that is not in the CV, **When** it is processed,
   **Then** those requirements are shown as gaps (never as matches) and the user is told how many
   citations could not be verified.
5. **Given** the pasted answer is not in the expected format (e.g., prose, truncated, wrapped in
   extra text that cannot be recovered), **When** it is submitted, **Then** a plain-language error
   explains what is wrong and how to fix it (e.g., "copy the AI's entire answer"), and no partial
   results are shown.
6. **Given** the user refreshes or closes the page while waiting for the AI, **When** they return,
   **Then** nothing has been kept and they must start again.

---

### User Story 3 - Open the prompt in Claude on my own plan (Priority: P3)

From the "Use your own AI" step, or by choosing "Open in Claude", the user clicks a button that
copies the prompt and opens Claude (web or desktop app) so they can run it on their own Claude
plan, then pastes the answer back exactly as in User Story 2.

**Why this priority**: A convenience on top of User Story 2 for users who already use Claude; it
adds no new analysis logic.

**Independent Test**: Click "Open in Claude" and verify the prompt is on the clipboard (or
prefilled where supported) and Claude opens in a new tab or the desktop app; pasting the answer
back works as in User Story 2.

**Acceptance Scenarios**:

1. **Given** the prompt is shown, **When** the user clicks "Open in Claude", **Then** the prompt is
   copied to the clipboard, Claude opens in a new tab (or the desktop app if installed), and a
   message tells the user to paste the prompt and then bring the answer back.
2. **Given** the prompt is too long to prefill automatically, **When** the user clicks "Open in
   Claude", **Then** Claude still opens and the user is told to paste the copied prompt.

---

### User Story 4 - Analyze with Google Gemini (Priority: P3)

The user picks "Google Gemini" (when enabled). If the installation uses a Gemini plan whose terms
may allow Google to use submitted content to improve its products, an extra consent checkbox
appears, unticked, stating this; the analysis cannot start until it is ticked. Results are shown
as with any other option.

**Why this priority**: Adds a third hosted provider (potentially free to operate); valuable but not
required for the other options.

**Independent Test**: Enable Gemini in a free-tier configuration, select it, confirm the extra
consent blocks submission until ticked, then confirm a full analysis completes.

**Acceptance Scenarios**:

1. **Given** Gemini is enabled with a configuration flagged as "may use content to improve
   products", **When** the user selects Gemini, **Then** an additional unticked consent naming
   Google and that use appears, and Analyze stays disabled until both consents are ticked.
2. **Given** Gemini is selected and the extra consent was not given, **When** a request reaches
   the server anyway, **Then** it is rejected with a clear message and nothing is sent to Google.
3. **Given** Gemini is enabled with a configuration that does not use content for training,
   **When** the user selects it, **Then** only the standard notice (naming Google) is shown.
4. **Given** Gemini's free quota is exhausted, **When** an analysis fails for that reason, **Then**
   the user is told the option is busy or over its limit and is suggested another option.

### Edge Cases

- Every server-side option is unavailable at load: only the manual options can be selected, and the
  form says why the others are greyed out.
- Quota limits (e.g., Gemini free tier) may not be detectable in advance: such an option can look
  available and still fail after submission, which is handled by FR-012.
- No option is enabled on the server: the form explains analysis is unavailable; "Use your own
  AI" counts as an option and may be the only one.
- The user switches option after ticking consent: consent is reset because the named provider
  changed.
- The pasted answer is extremely long (over 100,000 characters) or empty: rejected with a clear
  message.
- The pasted answer is valid but contains instructions or extra commentary around it: CVFit
  extracts the answer if it can be identified unambiguously; otherwise it shows the format error.
- The pasted answer contains scores: they are ignored; CVFit always computes scores itself.
- The pasted answer refers to requirements that do not exist, or misses some requirements: treated
  as invalid with a message naming the problem in plain language.
- The pasted answer describes a different CV or job (e.g., the user pasted an old answer):
  evidence fails verification, matches become gaps, and the user is warned that the answer does
  not seem to match this CV.
- Arabic CV or job description in manual mode: the prompt still asks for English results and the
  intro in the selected language (same rules as the existing analysis).
- Clipboard access is blocked by the browser: the prompt remains selectable so it can be copied
  manually.
- Intro regeneration after a manual-mode analysis: offered as a short new prompt to copy and an
  answer to paste back; server-side options regenerate as today.
- Rate limits: server-side options keep their existing limits; generating prompts and submitting
  pasted answers are also limited (more generously, since no AI cost is involved).

## Requirements *(mandatory)*

### Functional Requirements

**Choosing an option**

- **FR-001**: The system MUST offer, per analysis, only the options enabled by the CVFit operator,
  from: Claude, Local model, Google Gemini, Use your own AI, Open in Claude.
- **FR-002**: Each option MUST show a user-facing name and a one-line description stating who
  processes the CV and any cost or speed note (e.g., "may be slower").
- **FR-003**: One enabled option MUST be preselected (operator-defined default; otherwise the first
  enabled option).
- **FR-003a**: When the form loads, the system MUST check whether each enabled server-side option is
  currently reachable; unreachable options MUST be shown greyed out as "currently unavailable" and
  cannot be selected. The check MUST complete within 5 seconds per option, and an option whose
  check does not answer in time is shown as unavailable. Manual options are always available.
- **FR-004**: The system MUST reject any request that names an option that is not enabled, with a
  specific error, and MUST NOT send any data to a provider in that case.
- **FR-005**: The results MUST state which option produced them.

**Privacy and consent**

- **FR-006**: Before each analysis the consent notice MUST name the provider that will receive the
  CV, or state that it stays on the CVFit server (local model), or state that the user will send it
  themselves (manual options).
- **FR-007**: Changing the selected option MUST reset consent.
- **FR-008**: For an option configured as "provider may use content to improve its products", the
  system MUST require an additional consent, unticked by default, naming the provider and that use;
  the server MUST reject the analysis if it is missing.
- **FR-009**: In manual options CVFit MUST NOT send the CV or job description to any AI provider.
  CVFit's server reads the uploaded file to build the prompt, with the same file checks, in-memory
  processing and no-storage rules as the existing analysis.
- **FR-009a**: For every option, before CV text is sent to an AI or placed in a manual prompt, the
  system MUST remove email addresses, phone numbers and web/profile links from it, and the consent
  notice MUST say that contact details are removed. Evidence verification uses the same cleaned
  text, so quoted evidence never contains removed details.
- **FR-010**: The existing rules continue to apply to every option: nothing stored after the
  request, no CV or job description content in logs.

**Server-side options (Claude, Local model, Gemini)**

- **FR-011**: All server-side options MUST produce results through the same validation, evidence
  verification and scoring as the existing analysis, so results are comparable in format and
  rules.
- **FR-012**: When the selected option fails (unavailable, over quota, timed out), the error MUST
  name the option and suggest choosing another one.
- **FR-013**: Intro regeneration MUST use the same option that produced the analysis.

**Manual options (Use your own AI, Open in Claude)**

- **FR-014**: After upload, job description and consent, the system MUST present one self-contained
  prompt that instructs any capable AI to return CVFit's expected answer format, plus a Copy button
  and numbered instructions.
- **FR-015**: The prompt MUST include the same truthfulness rules as the server-side analysis (no
  invented facts, verbatim evidence, English results, intro in the chosen language and options).
- **FR-016**: "Open in Claude" MUST copy the prompt to the clipboard and open Claude in a new tab or
  the desktop app, prefilling the prompt when the length allows, and tell the user what to do next.
- **FR-017**: The user MUST be able to paste the AI's answer (up to 100,000 characters) and submit
  it.
- **FR-018**: The pasted answer MUST be treated as untrusted: validated against the expected format,
  with evidence verified against the CV the user uploaded, and all scores computed by CVFit; any
  scores in the answer are ignored.
- **FR-019**: An invalid answer MUST produce a plain-language error with a next step and MUST NOT
  produce partial results.
- **FR-020**: Unverifiable evidence in a pasted answer MUST turn the affected matches into gaps, and
  the results MUST tell the user how many citations could not be verified.
- **FR-021**: The manual flow MUST remain stateless on the server: the CV text needed to verify the
  answer is held only in the user's open page and is discarded on refresh or close.
- **FR-022**: Intro regeneration after a manual analysis MUST be offered as a short new prompt to
  copy plus an answer to paste back.

**Errors and limits**

- **FR-023**: New error cases MUST have stable codes and plain-language messages: option not
  enabled, additional consent missing, pasted answer empty, too long, unreadable format, or not
  matching the expected structure.
- **FR-024**: Generating prompts and submitting pasted answers MUST be rate limited per user.

### Key Entities

- **Analysis Option**: an operator-enabled way to analyze: identifier, user-facing name, short
  description, kind (server-side or manual), provider named in the notice, whether the extra
  "may use content to improve products" consent is required, and whether it is the default.
- **Manual Prompt**: the single self-contained prompt generated for one CV and job description,
  with the selected intro options; exists only in the user's open page.
- **Pasted Answer**: the text the user brings back from their AI; untrusted, size-limited, never
  stored.
- **Analysis Result** (existing): extended with the option that produced it and, for manual
  options, the number of citations that could not be verified.

## Success Criteria *(mandatory)*

### Measurable Outcomes


- **SC-001**: In 100% of analyses, the provider named before submission is the provider that
  processed the CV (or the user, for manual options).
- **SC-002**: In an audit of test runs, 0 analyses reach an option that is disabled or that
  requires extra consent the user did not give.
- **SC-003**: Excluding the time spent in the external AI, users complete the "Use your own AI"
  flow (copy prompt, paste answer, see results) in under 2 minutes in at least 80% of test
  sessions.
- **SC-004**: With at least 2 mainstream AI chat services, the generated prompt yields an answer
  CVFit accepts on the first paste in at least 80% of attempts.
- **SC-005**: 100% of pasted answers containing invented CV citations show those requirements as
  gaps, never as matches.
- **SC-006**: 100% of invalid pasted answers produce a specific, plain-language error rather than
  a generic failure or partial results.
- **SC-007**: The same CV and job description analyzed with any two server-side options produce
  results in the identical format, with all scores computed by the same rules.
- **SC-008**: In a test set of CVs containing contact details, 100% of email addresses, phone
  numbers and profile links are absent from every prompt sent to an AI or shown for copying.

## Assumptions

- The CVFit operator decides which options are enabled and the default; end users cannot enable
  options. "Use your own AI" and "Open in Claude" need no provider account on the server.
- "Local model" means a model running on the CVFit server, not on the user's own computer.
- The Gemini configuration (free or paid) is an operator choice; when the operator marks it as
  "may use content to improve products", the extra consent applies.
- "Open in Claude" uses Claude's normal web address or desktop app and relies on the user being
  signed in to their own plan; whether the prompt can be prefilled depends on what Claude supports
  and on prompt length; copy-and-paste always works.
- Manual-mode analysis is single-step (one combined prompt) because the user, not CVFit, runs it;
  server-side options keep the existing two-step process.
- No user preference (e.g., last-used option) is stored.
- Uploading the AI's answer as a file and sharing the answer by link are out of scope for this
  feature.
