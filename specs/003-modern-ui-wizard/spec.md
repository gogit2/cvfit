# Feature Specification: Modern UI & Step-by-Step Wizard

**Feature Branch**: `003-modern-ui-wizard`

**Created**: 2026-12-02

**Status**: Draft

**Input**: User description: "Modernize the CVFit web UI (frontend only; no API or behavior
changes to analysis). Clean and minimal visual direction with one indigo/violet accent. Replace the
single long page with a step-by-step wizard with a visible progress stepper: Upload CV → Job
description → Choose analysis option & consent → Results (copy-paste step between option and
results for the manual options). Users can go back without losing entered data (in memory only).
Extras: landing hero with tagline and 3-step 'how it works'; drag-and-drop CV upload with file
preview; animated circular score gauge with colored category bars; dark mode following the system
with a manual toggle (choice may be remembered on the device). Keep everything that exists today,
WCAG 2.1 AA, reduced motion respected, 360 px and up."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Guided, step-by-step analysis (Priority: P1)

A job seeker lands on CVFit, reads a short hero ("Make your CV fit the job" and how it works in 3
steps), presses "Get started", and is guided through four clear steps with a progress stepper:
1) upload the CV, 2) paste the job description, 3) choose the analysis option and give consent,
4) see the results. Each step shows only what is needed, with Back and Next buttons. For "Use your
own AI" and "Open in Claude", a "Run with your AI" step appears between step 3 and the results.

**Why this priority**: The wizard is the core of the redesign; it reduces cognitive load and makes
the existing flow easier to complete, especially on phones.

**Independent Test**: Complete a full analysis using only the wizard (with any enabled option) and
verify every existing capability is reachable: all options, consents, errors, results, intro copy
and regenerate.

**Acceptance Scenarios**:

1. **Given** the user opens CVFit, **When** the page loads, **Then** a hero with the tagline, a
   one-line explanation and 3 "how it works" steps is shown with a "Get started" button.
2. **Given** the user is on step 1 with no valid file, **When** they look at Next, **Then** it is
   disabled; **When** a valid file is chosen, **Then** Next becomes available.
3. **Given** the user is on step 2, **When** the job description is shorter than 100 or longer
   than 15,000 characters, **Then** Next is disabled and the counter explains why.
4. **Given** the user is on step 3, **When** consent (and training consent if required) is not
   given, **Then** the final action ("Analyze" or "Create prompt") is disabled.
5. **Given** the user is on any later step, **When** they press Back or click a completed step in
   the stepper, **Then** they return to that step with all entered data intact.
6. **Given** a server-side analysis is running, **When** the user waits, **Then** progress is shown
   on the results step and the stepper cannot be used to start a second analysis.
7. **Given** the analysis fails with an input error (e.g., unreadable file, job description too
   short), **When** the error is shown, **Then** it offers a button that takes the user to the step
   that needs fixing.
8. **Given** the user has results, **When** they press "Start a new analysis", **Then** all data is
   cleared and they return to step 1.
9. **Given** the user selects a manual option, **When** they complete step 3, **Then** the "Run
   with your AI" step (prompt, copy, open in Claude, paste answer) is shown in the stepper between
   step 3 and Results.

---

### User Story 2 - Modern, clean look and readable results (Priority: P1)

Every screen uses the new clean, minimal style: generous white space, rounded cards with soft
shadows, one indigo/violet accent, clear type hierarchy. Results lead with an animated circular
overall score gauge and colored category bars, followed by matched requirements, gaps,
suggestions, missing keywords and the intro, each in its own card.

**Why this priority**: It is the visible "modernized" outcome the redesign is for; it shares P1
with the wizard because the two ship together.

**Independent Test**: View each step and the results on desktop and phone, in light and dark mode,
and confirm the style rules and the gauge behaviour.

**Acceptance Scenarios**:

1. **Given** results are shown, **When** the page appears, **Then** the overall score is shown in a
   circular gauge that animates from 0 to the score in under 1.5 seconds and shows the number in
   its center.
2. **Given** the user's device asks for reduced motion, **When** results are shown, **Then** the
   gauge and bars appear at their final values without animation.
3. **Given** category scores, **When** they are shown, **Then** each has a horizontal bar whose
   color reflects its band (low < 50, medium 50–74, high ≥ 75) and the band is also stated in text,
   not by color alone; a not-assessed category shows "Not assessed" without a bar value.
4. **Given** a must-have gap capped the score, **When** results are shown, **Then** the cap notice
   is visible next to the gauge.

---

### User Story 3 - Drag-and-drop CV upload (Priority: P2)

On step 1 the user drags the CV file onto a large drop zone (or clicks it to browse, or uses the
keyboard), and sees a preview card with the file name, size and type, with a "Remove" / "Replace"
action.

**Why this priority**: Makes the first step faster and clearer, but browsing for a file already
works.

**Independent Test**: Drop a PDF, a DOCX, an unsupported file and a 6 MB file; verify the preview
for valid files and clear messages for invalid ones; repeat using only the keyboard.

**Acceptance Scenarios**:

1. **Given** step 1, **When** the user drags a file over the drop zone, **Then** the zone is
   highlighted; **When** they drop a PDF or DOCX up to 5 MB, **Then** a preview shows the name,
   size (e.g., "248 KB") and type ("PDF" / "Word").
2. **Given** the user drops an unsupported or oversized file, **When** it is checked, **Then** a
   plain-language message explains why and no file is selected.
3. **Given** the user drops several files, **When** they are checked, **Then** only one is accepted
   and the user is told to choose a single file.
4. **Given** a keyboard-only user, **When** they focus the drop zone and press Enter or Space,
   **Then** the file browser opens.
5. **Given** a file is selected, **When** the user presses Remove, **Then** the preview disappears
   and Next is disabled again.

---

### User Story 4 - Dark mode (Priority: P3)

The app follows the device's light/dark setting by default. A toggle in the header lets the user
switch between Light, Dark and System; the choice is remembered on this device.

**Why this priority**: Comfort feature; not required to analyze a CV.

**Independent Test**: Switch the device theme and the in-app toggle; verify every screen is legible
in both themes and the choice persists after reload.

**Acceptance Scenarios**:

1. **Given** no saved choice, **When** the device is in dark mode, **Then** CVFit opens in dark
   mode.
2. **Given** the user selects Light, **When** they reload, **Then** CVFit stays in light mode
   regardless of the device setting.
3. **Given** dark mode, **When** any screen is shown, **Then** text and controls meet the same
   contrast requirements as in light mode.

### Edge Cases

- The user refreshes in the middle of the wizard: they return to the hero/step 1 with nothing kept
  (CV data is never stored; only the theme choice is remembered).
- The browser blocks storage: the theme toggle still works for the current visit.
- The options list fails to load: step 3 shows the error with "Try again"; steps 1–2 stay usable.
- The user changes the CV or job description after a prompt was created in a manual option: the
  old prompt and pasted answer are discarded and step 3 must be completed again.
- The user goes back from Results to an earlier step: results stay available until they submit
  again; submitting replaces them.
- Very narrow screens (360 px): the stepper collapses to "Step 2 of 4 — Job description" with a
  progress bar.
- Arabic intro text: still right-to-left inside the redesigned intro card in both themes.
- Screen-reader users: moving between steps announces the new step title and moves focus to it.
- Rate-limit or provider errors on the results step: shown with the existing messages plus "Choose
  another option" which returns to step 3.

## Requirements *(mandatory)*

### Functional Requirements

**Landing**

- **FR-001**: The home screen MUST show a hero with the tagline "Make your CV fit the job", a
  one-sentence explanation, a 3-step "how it works" (Upload your CV → Paste the job → Get your fit
  and intro) and a primary "Get started" action that opens step 1.

**Wizard**

- **FR-002**: The analysis flow MUST be a wizard with a visible stepper: Upload CV, Job description,
  Analysis option, (Run with your AI — only for manual options), Results.
- **FR-003**: Each step MUST have Back (except the first) and a primary forward action that is
  enabled only when the step is valid, using the same validation rules as today.
- **FR-004**: Users MUST be able to return to any completed step via Back or the stepper without
  losing entered data; data is held only in memory for the current page.
- **FR-005**: Changing the CV or job description after a manual prompt was created MUST discard the
  prompt and any pasted answer.
- **FR-006**: Input errors returned after submission MUST offer a "Fix this" action that opens the
  relevant step (file errors → step 1, job description errors → step 2, option/consent/provider
  errors → step 3).
- **FR-007**: A "Start a new analysis" action MUST clear all data and return to step 1.
- **FR-008**: All existing capabilities MUST remain available: every analysis option with its
  consent texts and training consent, availability states, manual flow (copy, open in Claude, paste
  answer), results sections, unverified-citation notice, intro copy/regenerate/options, Arabic RTL,
  privacy page and all error messages.

**Visual design**

- **FR-009**: The interface MUST use one consistent visual system: indigo/violet accent, neutral
  backgrounds, rounded cards with soft shadows, consistent spacing scale and a modern sans-serif
  typeface with a clear heading/body hierarchy.
- **FR-010**: Results MUST lead with a circular overall score gauge (number in the center) and
  category bars colored by band (low < 50, medium 50–74, high ≥ 75), with the band also given in
  text.
- **FR-011**: Gauge and bar animations MUST last at most 1.5 seconds and MUST be disabled when the
  user's device requests reduced motion.

**Upload**

- **FR-012**: Step 1 MUST provide a drop zone that accepts drag-and-drop, click-to-browse and
  keyboard activation, accepts exactly one PDF or DOCX up to 5 MB, and shows a preview (name,
  human-readable size, type) with Remove/Replace.

**Theme**

- **FR-013**: The app MUST support light and dark themes, default to the device setting, and offer a
  header toggle (Light / Dark / System) whose choice is remembered on the device; nothing else is
  stored.

**Quality**

- **FR-014**: All screens MUST meet WCAG 2.1 AA in both themes (contrast, focus visible, keyboard
  operation, labels), announce step changes to assistive technology and move focus to the new
  step's heading.
- **FR-015**: All screens MUST work from 360 px wide without horizontal scrolling; on narrow screens
  the stepper becomes a compact "Step X of Y" indicator.
- **FR-016**: The redesign MUST NOT change the data sent to the server or the results produced.

### Key Entities

- **Wizard state** (in memory only): current step, completed steps, selected file, job description,
  selected option, consents, intro options, manual prompt and pasted answer, results.
- **Theme preference** (stored on the device): Light, Dark or System.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: At least 90% of first-time test users complete an analysis through the wizard without
  help, and at least as many as with the previous single-page design.
- **SC-002**: In side-by-side comparison, at least 70% of test users rate the new design as more
  modern and easier to use than the previous one.
- **SC-003**: An automated accessibility check reports 0 critical or serious issues on every step in
  both themes, and a keyboard-only user can complete the whole flow.
- **SC-004**: Every screen renders without horizontal scrolling at 360, 768 and 1280 px in both
  themes.
- **SC-005**: For the same CV, job description and option, the results shown are identical to
  those before the redesign (no change in data sent or results).
- **SC-006**: The first screen is interactive within 2 seconds on a typical mid-range phone over a
  4G connection.

## Assumptions

- Frontend-only change: no server API, analysis logic or stored-data rules change; the only new
  thing kept on the device is the theme preference (not personal or CV data).
- The wizard replaces the current single-page home; the privacy page keeps its content and gets the
  new style.
- The typeface is a widely available modern sans-serif loaded with the app or from the system; exact
  choice is a planning detail.
- English UI as today; only the intro paragraph can be Arabic.
- "Get started" can be skipped by returning users only within the same visit (the hero is always
  shown on a fresh load).
- Results bands (< 50, 50–74, ≥ 75) are presentation only and do not change scoring.
