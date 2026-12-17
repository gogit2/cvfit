# Feature Specification: Power My CV (Tailor a LaTeX CV to a Job)

**Feature Branch**: `004-power-my-cv`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "Feature name: power-my-cv. The user uploads their CV as a LaTeX
(.tex) file and pastes a job description. The AI rewrites the CV content so it matches the job
requirements as closely as possible, using only the user's real experience already in the CV (no
invented skills, jobs, dates, or achievements) — e.g. reword bullets to use the job's terms,
reorder/emphasize relevant experience and skills, surface relevant details already present. The
output is an updated .tex file that keeps the original LaTeX structure, commands, and formatting so
it still compiles, plus a view of what changed and why (linked to the job requirement each change
targets). The user can review the changes, then download the updated .tex."

## Clarifications

### Session 2026-12-06

- Q: Should the manual "use your own AI" / "Open in Claude" options also be offered for Power my
  CV? → A: Yes. All options the server enables are offered, including the manual ones; pasted
  answers go through the same checks as server-side results.
- Q: Where does Power my CV live in the app? → A: Both: its own entry next to the existing
  analysis, and a step offered after a match analysis that carries over the job description.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Get a tailored .tex CV for a job (Priority: P1)

A job seeker who writes their CV in LaTeX uploads their `.tex` file, pastes a job description and
starts "Power my CV". CVFit returns an updated `.tex` file in which the existing content is
reworded, reordered and emphasized to match the job, using only facts already in the CV. The user
downloads the file and compiles it with their usual LaTeX setup; it looks the same as before
except for the improved content.

**Why this priority**: This is the core value: a ready-to-use, tailored CV in the user's own
format, without manual rewriting.

**Independent Test**: Upload a known `.tex` CV that compiles, paste a job description, run the
feature and download the result. The result compiles with the same LaTeX setup, keeps the same
layout and personal details, contains wording aligned with the job, and contains no skill,
employer, title, date, degree, metric or achievement that is not in the original.

**Acceptance Scenarios**:

1. **Given** a valid `.tex` CV and a job description, **When** the user runs Power my CV, **Then**
   an updated `.tex` file is offered for download with a name based on the original (for example
   `mycv-powered.tex`).
2. **Given** the original file compiles, **When** the user compiles the updated file with the same
   setup, **Then** it compiles and the document structure (preamble, packages, custom commands,
   sections, environments, page layout) is unchanged.
3. **Given** the CV mentions a technology only inside a project description, **When** the job asks
   for that technology, **Then** the updated CV may surface it (for example in the skills list or a
   bullet) and the change cites the original CV text it came from.
4. **Given** the job asks for a skill the CV does not mention anywhere, **When** the result is
   produced, **Then** the updated CV does not claim that skill, and the skill is listed as a gap
   with a truthful suggestion ("if you have X, add it").
5. **Given** the CV contains name, email, phone and links, **When** the result is produced, **Then**
   these appear in the updated file exactly as in the original.

---

### User Story 2 - See what changed and why (Priority: P2)

Before downloading, the user sees a list of changes. Each change shows the original text, the new
text, the job requirement it targets, and the CV text that supports it. The user can accept or
reject each change; the downloaded file includes only accepted changes.

**Why this priority**: Users must trust and control what goes into their CV. It also makes the
no-fabrication rule visible and checkable.

**Independent Test**: Run the feature, reject two changes, accept the rest and download. The file
contains the accepted changes and the original text for the two rejected ones.

**Acceptance Scenarios**:

1. **Given** a completed result, **When** the user opens the changes view, **Then** each change
   shows before text, after text, the targeted job requirement and the supporting CV evidence.
2. **Given** the user rejects a change, **When** they download, **Then** that part of the CV is
   exactly as in the original.
3. **Given** the user rejects every change, **When** they download, **Then** the file is identical
   to the original.
4. **Given** a completed result, **When** the user looks at the summary, **Then** they see how many
   job requirements are now addressed by the CV and which remain gaps.

---

### User Story 3 - Choose who processes my CV (Priority: P3)

The user picks how the CV is processed among the options the server offers, as in the existing
analysis (feature 002), with the same disclosure and consent rules. This includes the manual
options: CVFit shows one prompt to copy into any AI (or open in Claude), and the user pastes the
AI's answer back.

**Why this priority**: Keeps privacy choice consistent across features; the feature still works
with only the default option.

**Independent Test**: With two options enabled, run the same CV and job with each; both produce a
valid updated file and changes list, and the option used is shown.

**Acceptance Scenarios**:

1. **Given** several options are enabled, **When** the user opens Power my CV, **Then** the same
   option choice and provider notice as in the analysis flow are shown before submitting.
2. **Given** an option is not enabled or lacks required consent, **When** a request uses it,
   **Then** it is rejected with a clear error.
3. **Given** a manual option is selected, **When** the user submits, **Then** CVFit shows the
   prompt to copy (with the notice that the user sends it themselves) and a box to paste the
   answer; a valid pasted answer gives the same changes view and download as server-side options.
4. **Given** a pasted answer that is not valid, cites text not in the CV, or would break the LaTeX,
   **When** it is submitted, **Then** invalid changes are dropped or a clear error is shown; nothing
   unchecked reaches the user's file.

---

### User Story 4 - Power my CV right after a match analysis (Priority: P3)

After a match analysis, the results page offers "Power my CV". The user uploads the `.tex` version
of their CV; the job description is carried over so they do not paste it again.

**Why this priority**: Natural next step for users who first check their match; the standalone
entry already delivers the core value.

**Independent Test**: Run a match analysis, click "Power my CV" on the results, upload a `.tex`
file without retyping the job, and get the same kind of result as the standalone entry.

**Acceptance Scenarios**:

1. **Given** match results are shown, **When** the user chooses "Power my CV", **Then** the job
   description is already filled in and only the `.tex` upload is needed.
2. **Given** the user reaches Power my CV this way, **When** they continue, **Then** the provider
   choice and notice are shown again before anything is sent.

---

### Edge Cases

- File is not LaTeX (renamed PDF/DOCX, binary, random text) → rejected as unsupported format.
- File is LaTeX but has no CV-like content (no sections/items with text) → clear "could not find
  CV content" error.
- CV is split over several files (`\input`, `\include`, external `.cls`/`.sty`) → only the uploaded
  file is changed; other files are not needed and are referenced exactly as before. Content that
  lives only in other files is not tailored, and the user is told so.
- CV uses custom macros for entries (for example `\cventry{...}{...}`) → text arguments may be
  reworded; macro names, argument count and order stay the same.
- Special LaTeX characters in new text (`&`, `%`, `$`, `#`, `_`, `{`, `}`, `~`, `^`, `\`) → escaped
  so the file still compiles.
- AI output would break the structure (unbalanced braces, removed or added commands, changed
  preamble) → that change is dropped; if the result as a whole cannot be made safe, a clear error is
  shown instead of a broken file.
- AI output contains a claim with no supporting CV text → that change is dropped and never shown.
- Pasted answer (manual options) is not valid JSON, has the wrong shape, or is for a different
  CV → clear "invalid pasted answer" error; no partial file.
- Prompt is too long to open prefilled in Claude → the user copies it instead, as in the existing
  "Open in Claude" option.
- CV and job in different languages, or Arabic text → output stays in the CV's language; Arabic
  text and RTL commands are preserved.
- Comments in the `.tex` file (`% ...`) → left unchanged and never treated as CV content or
  instructions.
- Job description or CV text tries to give instructions to the AI → treated as data only.
- File over the size limit, empty job description, too-short job description, rate limit, AI
  unavailable → the same structured errors as the existing analysis.
- The CV already matches the job well → few or no changes; the user is told no strong
  improvements were found rather than getting forced edits.

## Requirements *(mandatory)*

### Functional Requirements

**Input**

- **FR-001**: Users MUST be able to upload a CV as a single LaTeX `.tex` file and paste a job
  description to start Power my CV.
- **FR-002**: System MUST verify the file is LaTeX text by content, not only by extension, and
  reject anything else with a clear error.
- **FR-003**: System MUST apply the same size limit, job description length rules and per-client
  rate limiting as the existing analysis (with its own rate limit bucket).

**Truthfulness**

- **FR-004**: System MUST NOT add any skill, tool, employer, job title, date, degree,
  certification, metric, number or achievement that does not appear in the original CV text.
- **FR-005**: Allowed changes are limited to: rewording existing text (including using the job's
  terms for things the CV already describes), reordering items within a section (bullets, skills,
  entries in the same section), shortening text, and surfacing a fact already stated elsewhere in
  the CV into another place (for example the skills list or summary).
- **FR-006**: Every change MUST cite the original CV text that supports it; the system MUST verify
  that this text exists in the original CV and MUST drop any change whose evidence cannot be found.
- **FR-007**: System MUST NOT delete whole entries (jobs, education, projects, certifications) or
  change dates, employers, titles, degrees or contact details.
- **FR-008**: Job requirements that the CV cannot truthfully meet MUST be listed as gaps with
  suggestions phrased as actions the user can take ("if you have X, state it"), never inserted
  into the CV.

**Output and LaTeX safety**

- **FR-009**: The output MUST be a `.tex` file that keeps the original preamble, packages, document
  class, custom command definitions, section order, environments, comments and layout unchanged;
  only CV text content may change.
- **FR-010**: System MUST check every change for LaTeX safety (balanced braces and environments,
  same commands and argument counts, special characters escaped) and drop unsafe changes.
- **FR-011**: If, after dropping unsafe or unsupported changes, the result is still not
  structurally safe, the system MUST return a clear error and MUST NOT offer a broken file.
- **FR-012**: Contact details (name, email, phone, links, address) MUST be removed from the text
  sent to any AI or placed in any prompt, and MUST appear in the output exactly as in the original.
- **FR-013**: The output language MUST match the CV's language; Arabic text and RTL markup MUST be
  preserved.

**Review and download**

- **FR-014**: Users MUST see a list of changes, each with before text, after text, the targeted job
  requirement and the supporting CV evidence.
- **FR-015**: Users MUST be able to accept or reject each change; all changes start accepted.
- **FR-016**: Users MUST be able to download the updated `.tex` containing only accepted changes;
  rejecting all changes MUST give a file identical to the original.
- **FR-017**: Users MUST see a short summary: number of changes, job requirements addressed by the
  CV, and remaining gaps.

**Providers, privacy and errors**

- **FR-018**: Users MUST be able to choose how the CV is processed among all options the server
  enables, including the manual "use your own AI" and "Open in Claude" options, with the same
  provider notice and consent rules as the existing analysis.
- **FR-018a**: In manual options, CVFit MUST show one prompt to copy (contact details removed) and
  accept the pasted answer; the pasted answer is untrusted and MUST pass the same validation,
  evidence checks (FR-006) and LaTeX safety checks (FR-010, FR-011) as server-side output, with a
  clear error when it is invalid.
- **FR-019**: The uploaded file, its text, the job description and the produced file MUST be
  processed in memory only and discarded when the request completes; none of them may appear in
  logs, metrics or error messages. The download is built in the user's browser from the returned
  result, so nothing is kept on the server for later download.
- **FR-020**: Errors MUST use the existing structured error format with stable codes and plain
  messages, adding codes for: not a LaTeX file, no CV content found, and result not safe to
  produce.
- **FR-021**: Power my CV MUST be reachable both as its own entry next to the existing analysis and
  as a step offered on the match analysis results.
- **FR-022**: When started from match results, the job description MUST be carried over within the
  same browser session (never stored on the server); the user uploads the `.tex` file and sees the
  provider choice and notice again before submitting.

### Key Entities

- **LaTeX CV**: the uploaded `.tex` file; its structure (preamble, commands, environments) is fixed
  and its text content is what may be tailored.
- **Job Requirement**: a single requirement taken from the job description; each change and gap
  links to one or more.
- **Change**: one proposed edit with location in the file, before text, after text, change type
  (reword, reorder, surface, shorten), targeted requirement(s), supporting CV evidence, and
  accepted/rejected status.
- **Gap**: a job requirement the CV cannot truthfully meet, with a truthful suggestion.
- **Powered CV Result**: the full set of changes, gaps and summary from which the downloadable file
  is built.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For a test set of at least 10 real-world `.tex` CVs that compile, 100% of the files
  produced (with all changes accepted) compile with the same setup as their original.
- **SC-002**: On the same test set, 0 fabricated facts: every skill, employer, title, date, degree,
  metric and achievement in the output exists in the original (verified by automated evidence
  checks and manual review).
- **SC-003**: On the same test set, the share of job requirements addressed by the CV is higher
  after tailoring than before for at least 80% of CV/job pairs that have room to improve.
- **SC-004**: Contact details are identical between original and output in 100% of test cases.
- **SC-005**: Users go from upload to downloading the tailored file in under 3 minutes, excluding
  AI processing time; with the hosted AI the result arrives in under 60 seconds for a typical
  2-page CV.
- **SC-006**: In review sessions, at least 8 of 10 users can find why a given change was made (its
  requirement and evidence) without help.

## Assumptions

- Target users already write their CV in LaTeX and can compile it themselves; CVFit does not
  compile LaTeX or produce a PDF in this feature.
- Only one `.tex` file is uploaded; supporting files (`.cls`, `.sty`, images, `\input` files) stay
  on the user's machine and are not needed.
- PDF and DOCX CVs are out of scope for Power my CV; they keep using the existing analysis.
- Cover letters, writing new sections, and editing the layout or styling are out of scope.
- The feature reuses the existing request limits, error format, provider choice, contact-detail
  removal and evidence checks where they apply.
- No accounts or history: closing the page loses the result, as with the existing analysis.
- **Dependency — constitution**: covered by constitution v1.2.0 (2026-12-06), which accepts `.tex`
  input for this feature and adds Principle VIII (Safe Document Output).
