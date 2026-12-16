---

description: "Task list for Modern UI & Step-by-Step Wizard (003-modern-ui-wizard)"
---

# Tasks: Modern UI & Step-by-Step Wizard

**Input**: Design documents from `/specs/003-modern-ui-wizard/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/ui-contract.md,
quickstart.md

**Tests**: REQUIRED (constitution Principle V; spec SC-003 needs automated accessibility checks).
Write Jest specs first per story; keep the existing 111 tests passing (update ones whose markup
moves). No API changes (FR-016).

**Organization**: By user story. Frontend only.

## Path Conventions

- `WEB/` = `cvfit-web/src/app/`; global styles in `cvfit-web/src/`.

---

## Phase 1: Setup

- [X] T001 Add dependencies in `cvfit-web/package.json`: `@fontsource-variable/inter@^5` (runtime) and `jest-axe@^11` + `@types/jest-axe` (dev); run `npm install`
- [X] T002 [P] Register `toHaveNoViolations` from `jest-axe` in `cvfit-web/setup-jest.ts`
- [X] T003 [P] Tighten the initial budget in `cvfit-web/angular.json` to `maximumWarning: "400kB"`, `maximumError: "500kB"` (research R8)
- [X] T004 [P] Remove the Google Fonts Roboto `<link>` from `cvfit-web/src/index.html` (keep Material Symbols) and import `@fontsource-variable/inter` in `cvfit-web/src/styles.scss`

---

## Phase 2: Foundational (blocks all stories)

- [X] T005 Create `cvfit-web/src/styles/_tokens.scss` with the tokens from `contracts/ui-contract.md` (`--cv-radius-card: 16px`, `--cv-radius-control: 10px`, `--cv-space-1…6: 4, 8, 12, 16, 24, 40px`, `--cv-shadow-card` light/dark, `--cv-band-low/medium/high` light `#B3261E/#8A5300/#1E6B3A`, dark `#F2B8B5/#FFB95C/#8DD9A4`, all via `light-dark()`)
- [X] T006 Rewrite `cvfit-web/src/styles.scss`: `mat.theme` with `primary: mat.$violet-palette`, `tertiary: mat.$magenta-palette`, typography `('Inter Variable', system-ui, sans-serif)`; `html { color-scheme: light dark }`; `html[data-theme=light] { color-scheme: light }`, `html[data-theme=dark] { color-scheme: dark }`; body background/text from Material system variables; shared `.cv-card` (radius, shadow, padding `--cv-space-5`), `.cv-section` spacing, focus-visible outline using primary; `@media (prefers-reduced-motion: reduce) { *, *::before, *::after { transition-duration: 0s !important; animation-duration: 0s !important } }`; import `styles/tokens`
- [X] T007 [P] Create `WEB/core/theme.service.ts`: signal `preference: 'light' | 'dark' | 'system'` (default `system`), `set(pref)` writes `document.documentElement.dataset.theme` (removed for system) and saves to `localStorage['cvfit.theme']` inside try/catch; reads the saved value on startup (invalid → `system`)
- [X] T008 [P] Spec `WEB/core/theme.service.spec.ts`: default system; set dark/light updates `data-theme` and storage; storage throwing → still applies; invalid stored value ignored
- [X] T009 Create `WEB/core/wizard.store.ts` per `data-model.md`: `WizardStep` enum `HERO, UPLOAD, JOB, OPTION, RUN_WITH_AI, RESULTS`; `current` signal starting `HERO`; computed `visibleSteps` ("`[UPLOAD, JOB, OPTION, RESULTS]`; inserts `RUN_WITH_AI` before `RESULTS` when the selected option kind is `MANUAL`"); computed `canProceed` per step (UPLOAD: valid file; JOB: "trimmed length 100–15,000"; OPTION: option available + consent (+ training consent if required); RUN_WITH_AI: answer non-empty); `completed` set; `next()`, `back()`, `goTo(step)` (only to completed or current step); `busy` from `AnalysisStore`; `stepForError(code)` mapping from research R4; `startOver()` resets `AnalysisStore` and goes to `UPLOAD`
- [X] T010 [P] Spec `WEB/core/wizard.store.spec.ts`: visible steps for server vs manual option; next blocked when invalid; goTo future step ignored; back keeps data; `stepForError` table from research R4; `startOver` clears store and returns to UPLOAD
- [X] T011 Move validation helpers out of `WEB/features/input-form/input-form.component.ts` into `WEB/core/input-validation.ts` (file extension/size check with existing messages, job description bounds) so steps and the wizard store share them; keep `AnalysisStore` as the single source of truth for file, job description, option and consents (add signals there if the form held them locally)

**Checkpoint**: theme compiles; stores tested; existing tests green

---

## Phase 3: User Story 1 — Guided step-by-step analysis (Priority: P1) 🎯 MVP

**Goal**: Hero + wizard replacing the single page, all existing capabilities reachable.

**Independent Test**: quickstart M1–M4, M8, M10.

### Tests (first)

- [X] T012 [P] [US1] `WEB/shared/stepper/stepper.component.spec.ts`: `<nav aria-label="Progress">` + `<ol>`; current `aria-current="step"`; completed items are buttons emitting `goTo`; future items not focusable; compact mode text "Step 2 of 4 — Paste the job description" when width < 600 px (inject a `BreakpointObserver` stub); jest-axe no violations
- [X] T013 [P] [US1] `WEB/features/wizard/wizard.component.spec.ts`: hero → Get started → upload step; Next disabled until valid on each step; Back keeps file/JD/option; manual option shows "Run it with your AI" step; error `JOB_DESCRIPTION_TOO_SHORT` shows "Fix this" that opens job step; `UNSUPPORTED_FORMAT` → upload; `AI_UNAVAILABLE` → option step ("Choose another option"); "Start a new analysis" clears and opens upload; focus moves to the new step `<h2>` and live region announces "Step N of M: {heading}"; jest-axe on each step
- [X] T014 [P] [US1] Update existing specs whose markup moved (`WEB/features/home/home.page.spec.ts`, `WEB/features/input-form/input-form.component.spec.ts`) to target the new step components; keep their assertions (consent texts, training consent, option reset, manual consent text, contact-removal note)

### Implementation

- [X] T015 [P] [US1] Create `WEB/shared/stepper/stepper.component.ts` (+ html/scss) per `contracts/ui-contract.md` (inputs: steps with titles, current, completed; output: `goTo`); compact header + `mat-progress-bar` below 600 px; `data-testid="stepper"`
- [X] T016 [P] [US1] Create `WEB/features/hero/hero.component.ts` (+ html/scss): h1 "Make your CV fit the job", one-sentence explanation, 3 "how it works" cards (Upload your CV → Paste the job → Get your fit and intro) with Material Symbols icons, primary "Get started" (`data-testid="hero-start"`)
- [X] T017 [US1] Create `WEB/features/wizard/upload-step/upload-step.component.ts`: heading "Upload your CV"; for now hosts the existing file input + validation via `input-validation.ts` (replaced by the drop zone in US3); `data-testid="step-upload"`
- [X] T018 [P] [US1] Create `WEB/features/wizard/job-step/job-step.component.ts`: heading "Paste the job description"; textarea with live counter and bounds message (100–15,000); `data-testid="step-job"`
- [X] T019 [US1] Create `WEB/features/wizard/option-step/option-step.component.ts`: heading "Choose how to analyze"; `option-picker`, recipient consent text, contact-removal note, training consent (moved from `input-form`); primary "Analyze" (server) or "Create prompt" (manual); options error with "Try again"; `data-testid="step-option"`
- [X] T020 [P] [US1] Create `WEB/features/wizard/run-step/run-step.component.ts`: heading "Run it with your AI"; wraps existing `manual-flow` component; `data-testid="step-run"`
- [X] T021 [US1] Create `WEB/features/wizard/results-step/results-step.component.ts`: heading "Your CV fit"; progress while busy; error banner with "Fix this" (`data-testid="fix-this"`) using `stepForError`; existing result cards + intro panel; "Start a new analysis" (`data-testid="start-over"`); `data-testid="step-results"`
- [X] T022 [US1] Create `WEB/features/wizard/wizard.component.ts` (+ html/scss): shows hero or stepper + current step; Back/Next bar (`wizard-back`, `wizard-next`) on UPLOAD/JOB; focus management (`h2` tabindex -1 focused after step change) and `aria-live="polite"` announcer; navigation disabled while busy; invalidates manual prompt/answer when CV or JD changes after prompt creation (FR-005)
- [X] T023 [US1] Extend `WEB/shared/error-banner/error-banner.component.ts` with optional `actionLabel` + `action` output for "Fix this"
- [X] T024 [US1] Route `''` to the wizard in `WEB/app.routes.ts`; delete `WEB/features/home/home.page.ts` and `WEB/features/input-form/*` once all their behaviour lives in the steps (keep specs migrated in T014)

**Checkpoint**: Full flow works through the wizard with every option

---

## Phase 4: User Story 2 — Modern look and readable results (Priority: P1)

**Goal**: New visual system applied everywhere; gauge + banded bars.

**Independent Test**: quickstart M5 (visual), M7, M11.

- [X] T025 [P] [US2] `WEB/features/results/score-gauge/score-gauge.component.spec.ts`: renders number and `aria-label="Overall match 84 out of 100"`; dashoffset proportional to score; reduced motion (stub `matchMedia`) shows final value immediately; cap notice slot shown when `capApplied`; jest-axe
- [X] T026 [P] [US2] Update `WEB/features/results/category-breakdown/category-breakdown.component.spec.ts`: band text Low/Medium/High at 49/50/74/75 boundaries; band CSS class; "Not assessed" without bar value
- [X] T027 [US2] Create `WEB/features/results/score-gauge/score-gauge.component.ts` per research R5 (SVG ring, stroke transition ≤ 1.2 s, count-up via `requestAnimationFrame`, skipped under reduced motion; `role="img"`; `data-testid="score-gauge"`)
- [X] T028 [US2] Restyle `WEB/features/results/score-summary/score-summary.component.ts` to use the gauge, "Analyzed with {option}" chip, cap notice and unverified-citation notice beside it
- [X] T029 [US2] Restyle `WEB/features/results/category-breakdown/category-breakdown.component.ts`: horizontal bars colored with `--cv-band-*` (low < 50, medium 50–74, high ≥ 75), band text label, weight %, reasons; width transition ≤ 1.2 s; `data-testid="category-bar-{CATEGORY}"`
- [X] T030 [P] [US2] Restyle result cards to `.cv-card`: `WEB/features/results/requirements-list/`, `suggestions-list/`, `missing-keywords/`, and `WEB/features/intro-panel/` (keep RTL attributes and behaviour)
- [X] T031 [P] [US2] Restyle `WEB/features/option-picker/` (cards with accent border when selected), `WEB/features/manual-flow/`, `WEB/shared/progress/`, `WEB/shared/error-banner/`, and `WEB/features/privacy/privacy.page.ts` to the new tokens

**Checkpoint**: All screens use the new style

---

## Phase 5: User Story 3 — Drag-and-drop upload (Priority: P2)

**Goal**: Drop zone with preview on step 1.

**Independent Test**: quickstart M6.

- [X] T032 [P] [US3] `WEB/features/upload-dropzone/upload-dropzone.component.spec.ts`: drop valid PDF/DOCX → preview with name, size label (e.g., `248 KB`, `1.2 MB`) and type `PDF`/`Word`; `.txt` and 6 MB → existing messages, nothing selected; two files → "Please choose a single file"; Enter/Space opens the hidden input; Remove clears selection; dragover adds highlight class; jest-axe
- [X] T033 [US3] Create `WEB/features/upload-dropzone/upload-dropzone.component.ts` (+ html/scss) per research R6 (role="button", tabindex 0, hidden `<input type="file" accept=".pdf,.docx">`, drag events, validation via `input-validation.ts`, preview card with Remove/Replace; `data-testid="dropzone"`, `file-preview`, `file-remove`); size label rule: "B / KB (1 decimal under 10) / MB (1 decimal)"
- [X] T034 [US3] Use the drop zone in `WEB/features/wizard/upload-step/upload-step.component.ts` (replace the plain input)

---

## Phase 6: User Story 4 — Dark mode (Priority: P3)

**Goal**: System default + manual Light/Dark/System toggle.

**Independent Test**: quickstart M5.

- [X] T035 [P] [US4] `WEB/shared/theme-toggle/theme-toggle.component.spec.ts`: three choices with accessible names, reflects `ThemeService.preference`, selecting calls `set`; jest-axe
- [X] T036 [US4] Create `WEB/shared/theme-toggle/theme-toggle.component.ts`: Material button-toggle or menu (light_mode / dark_mode / contrast icons) with labels "Light", "Dark", "System"; `data-testid="theme-toggle"`
- [X] T037 [US4] Redesign the header in `WEB/app.component.ts`: logo mark + "CVFit", privacy link, theme toggle; initialize `ThemeService` at startup

---

## Phase 7: Polish & Cross-Cutting

- [X] T038 Responsive pass at 360/768/1280 px across `WEB/features/**` and `cvfit-web/src/styles.scss` (no horizontal scroll; compact stepper; touch targets ≥ 44 px)
- [X] T039 [P] Performance: wrap results components in `@defer` in `results-step`; run `npx ng build` and confirm the initial bundle is within the 400 kB warning budget; record the size in `specs/003-modern-ui-wizard/checklists/validation-run.md`
- [ ] T040 [P] Update `cvfit-web/README.md` and root `README.md` (wizard flow, theme toggle, Inter font)
- [ ] T041 Run `npm test` and `npx ng build`; then quickstart M1–M12 in a browser and record results in `specs/003-modern-ui-wizard/checklists/validation-run.md` (mark any not run with reason)

---

## Dependencies & Execution Order

- Setup (T001–T004) → Foundational (T005–T011) → stories.
- **US1** needs Foundational. **US2** needs US1's results step (T021) for the gauge placement but its restyle tasks (T030, T031) can run alongside US1. **US3** needs T017. **US4** needs T007 only — can run in parallel with US1.
- Key chains: T009→T013→T022; T011→T017/T018/T019; T027→T028; T033→T034; T007→T036→T037.

### Parallel opportunities

- T002–T004; T007/T008 with T009/T010; T012–T014 and T015/T016/T018/T020; T025/T026/T030/T031; US4 (T035–T037) alongside US1.

## Parallel Example: User Story 1

```bash
Task: "Stepper component in cvfit-web/src/app/shared/stepper/"
Task: "Hero component in cvfit-web/src/app/features/hero/"
Task: "Job step in cvfit-web/src/app/features/wizard/job-step/"
Task: "Run step in cvfit-web/src/app/features/wizard/run-step/"
```

## Implementation Strategy

1. **MVP = Setup + Foundational + US1 + US2** (both P1): the wizard in the new style.
2. **+ US3** drop zone, **+ US4** dark-mode toggle (system dark mode already works after T006).
3. Polish: responsive, performance budget, docs, manual validation.

## Notes

- Never store CV, job description or results; only `cvfit.theme`.
- Do not change requests sent to the server (FR-016); existing API specs must keep passing.
- Do not report manual checks as done unless performed.
