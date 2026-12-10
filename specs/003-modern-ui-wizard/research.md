# Research: Modern UI & Step-by-Step Wizard

**Feature**: `003-modern-ui-wizard` | **Date**: 2026-12-02 | Frontend only (`cvfit-web`).

## R1. Theme, accent and dark mode

- **Decision**: Keep Angular Material 3 theming (`mat.theme`) and switch the palette to
  `mat.$violet-palette` (primary) with `mat.$magenta-palette` (tertiary). Material 3 emits colors with
  CSS `light-dark()`, so one theme serves both modes: `html { color-scheme: light dark }` by default
  (follows the device), and a `ThemeService` sets `color-scheme: light` or `dark` on `<html>` for a
  manual choice. App-specific design tokens (spacing scale, radii, shadows, gauge band colors) are
  CSS custom properties in `src/styles/_tokens.scss`, also defined with `light-dark()`.
- **Persistence**: the choice (`light` | `dark` | `system`) is stored under one `localStorage` key
  (`cvfit.theme`), wrapped in try/catch; if storage is blocked the toggle still works for the visit.
  No other data is stored (constitution Principle II/VI unaffected: not personal or CV data).
- **Alternatives**: two separate compiled themes swapped by class (rejected: doubles CSS, no gain
  with `light-dark()`); a third-party UI kit (rejected: second design system).

## R2. Typography

- **Decision**: Inter (variable) self-hosted via the `@fontsource-variable/inter` package (v5.x),
  set as the Material typography `plain-family`/`brand-family`. Self-hosting avoids an extra
  third-party request at page load and works offline.
- **Alternatives**: Google Fonts link (today's Roboto approach; rejected: external request revealing
  visitor IPs to a third party); system font stack only (acceptable fallback, kept in the stack).
- **Dependency justification** (constitution VI): one small font package, MIT/OFL licensed.

## R3. Wizard mechanics

- **Decision**: A custom wizard rather than `mat-stepper`:
  - `WizardStore` (signals) holds the current step and derives the visible step list (adds "Run with
    your AI" only for manual options) and per-step validity from the existing `AnalysisStore`.
  - `StepperComponent` (presentational): `<ol>` with `aria-current="step"`, completed steps as
    buttons, future steps disabled; below 600 px it renders "Step X of Y — Title" plus a linear
    progress bar.
  - Each step is its own component; on step change, focus moves to the step's `<h2>` (tabindex
    -1) and an `aria-live="polite"` region announces "Step 2 of 4: Job description".
- **Rationale**: dynamic step list, compact mobile header and precise focus control are awkward with
  `mat-stepper`; the custom version is ~150 lines and fully testable.
- **Alternatives**: `mat-stepper` linear/editable (rejected for the reasons above); route per step
  (rejected: refresh would land mid-wizard with no data, confusing).

## R4. Error → step mapping (FR-006)

| Error codes | "Fix this" opens |
|---|---|
| `CV_FILE_MISSING`, `FILE_TOO_LARGE`, `UNSUPPORTED_FORMAT`, `UNREADABLE_FILE`, `EMPTY_CV_TEXT` | Step 1 |
| `JOB_DESCRIPTION_EMPTY`, `JOB_DESCRIPTION_TOO_SHORT`, `JOB_DESCRIPTION_TOO_LONG` | Step 2 |
| `CONSENT_REQUIRED`, `TRAINING_CONSENT_REQUIRED`, `OPTION_NOT_ENABLED`, `AI_UNAVAILABLE`, `AI_INVALID_OUTPUT`, `RATE_LIMITED` | Step 3 ("Choose another option") |
| `MANUAL_ANSWER_*` | Stay on "Run with your AI" (existing inline errors) |

## R5. Score gauge and bars

- **Decision**: Inline SVG ring (`<circle>` with `stroke-dasharray`/`stroke-dashoffset`) animated
  with a CSS transition of ≤ 1.2 s; the number counts up via `requestAnimationFrame` over the same
  duration. Reduced motion: a `prefers-reduced-motion: reduce` media query sets transitions to none,
  and the component checks `matchMedia` to skip the count-up. Bars are CSS width transitions with
  the same rule. Bands: low < 50 (error tone), medium 50–74 (warning/amber tone), high ≥ 75
  (success/green tone); band text ("Low"/"Medium"/"High") always shown; colors checked for 3:1
  non-text contrast in both themes. The gauge has `role="img"` and an `aria-label` "Overall match
  84 out of 100".
- **Alternatives**: charting library (rejected: heavy for one ring); `mat-progress-spinner`
  determinate (rejected: limited styling, no count-up).

## R6. Drag-and-drop upload

- **Decision**: `UploadDropzoneComponent`: a `<button>`-like region (role="button", tabindex 0,
  Enter/Space opens a hidden `<input type="file" accept=".pdf,.docx">`) handling `dragenter/over/
  leave/drop`; validates count (exactly 1), extension/type and size (≤ 5 MB) with the existing
  messages; preview card shows name, human-readable size (B/KB/MB), type label ("PDF"/"Word") and
  Remove/Replace. Server-side type checking is unchanged.

## R7. Accessibility verification (SC-003)

- **Decision**: add `jest-axe` (11.x, with `axe-core` 4.x) as a dev dependency and run axe on each
  step component in Jest (jsdom) in both themes; jsdom cannot compute contrast, so color contrast is
  verified with the token table in `contracts/ui-contract.md` (pre-computed ratios) and a manual
  browser check (quickstart).
- **Dependency justification**: dev-only; automates the constitution's accessibility quality gate.

## R8. Performance (SC-006)

- **Decision**: hero and step 1 in the initial bundle; results components lazy-loaded with
  `@defer (on viewport)`/when results exist; keep the production initial bundle ≤ 400 kB raw
  (current 308 kB) — enforced by the Angular budget in `angular.json`.
