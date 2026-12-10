# Implementation Plan: Modern UI & Step-by-Step Wizard

**Branch**: `003-modern-ui-wizard` | **Date**: 2026-12-02 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/003-modern-ui-wizard/spec.md`

## Summary

Frontend-only redesign of `cvfit-web`: a Material 3 violet theme with self-hosted Inter, design
tokens and automatic light/dark (`light-dark()` + `color-scheme`, manual toggle remembered on the
device); a hero landing; a custom signal-driven wizard (Upload → Job → Option → [Run with your AI]
→ Results) wrapping the existing `AnalysisStore`, with an accessible stepper, focus management and
error → step "Fix this"; a drag-and-drop upload with preview; and an SVG score gauge plus banded
category bars that respect reduced motion. No API or result changes. Details:
[research.md](research.md).

## Technical Context

**Language/Version**: TypeScript, Angular 22.3 (standalone, signals, zoneless)

**Primary Dependencies**: Angular Material/CDK 22.3 (existing); new: `@fontsource-variable/inter`
5.x (runtime, font), `jest-axe` 11.x (dev, accessibility tests)

**Storage**: `localStorage` key `cvfit.theme` only (theme preference); everything else in memory

**Testing**: Jest + jest-preset-angular (existing), jest-axe; manual browser checks (quickstart)

**Target Platform**: evergreen browsers, phone/tablet/desktop ≥ 360 px

**Project Type**: Web SPA (frontend of the existing web application)

**Performance Goals**: interactive ≤ 2 s on mid-range phone/4G; initial bundle ≤ 400 kB raw

**Constraints**: WCAG 2.1 AA both themes; animations ≤ 1.5 s and off under reduced motion; no
change to server requests (FR-016)

**Scale/Scope**: 6 wizard views, ~8 new components, restyle of ~10 existing components

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.* Constitution v1.1.0.

| Principle | Assessment | Status |
|---|---|---|
| I. Truthfulness | No change to analysis or results; display-only bands | PASS |
| II. Privacy | No new data sent; only theme preference stored on device (not personal/CV data); fonts self-hosted (no third-party font request) | PASS |
| III. Explainability | Reasons, evidence and cap notice kept; bands add text labels | PASS |
| IV. AI integration | Untouched | PASS |
| V. Testability | Jest specs per new component + jest-axe; existing 111 tests kept green | PASS |
| VI. Stateless & scope | Wizard state in memory; no accounts/history; two small dependencies justified in research R2/R7 | PASS |
| VII. Clear errors | Same messages plus "Fix this" navigation | PASS |
| Tech constraints | Angular + Material + RTL + responsive as mandated | PASS |

**Post-design re-check**: PASS.

## Project Structure

### Documentation (this feature)

```text
specs/003-modern-ui-wizard/
├── plan.md, research.md, data-model.md, quickstart.md
├── contracts/ui-contract.md
├── checklists/requirements.md
└── tasks.md            # /speckit-tasks
```

### Source Code (`cvfit-web/src/`)

```text
styles.scss                      # violet M3 theme, Inter, color-scheme, base styles
styles/_tokens.scss              # spacing, radii, shadows, band colors (light-dark)
app/
├── app.component.ts             # new header: logo, theme toggle, privacy link
├── core/
│   ├── theme.service.ts         # light | dark | system, persisted safely
│   └── wizard.store.ts          # steps, validity, navigation, error→step mapping
├── shared/
│   ├── stepper/                 # accessible stepper + compact mobile header
│   ├── theme-toggle/
│   └── error-banner/            # + "Fix this" action
└── features/
    ├── hero/                    # landing
    ├── wizard/                  # wizard shell (replaces home page layout)
    │   ├── upload-step/         # uses upload-dropzone
    │   ├── job-step/
    │   ├── option-step/         # option-picker + consents (from input-form)
    │   ├── run-step/            # wraps manual-flow
    │   └── results-step/        # gauge + existing result cards + intro panel
    ├── upload-dropzone/
    ├── results/score-gauge/     # new SVG gauge
    └── results/*                # restyled existing cards (category bars with bands)
```

**Structure Decision**: Keep the single Angular project. `input-form` is split into the upload,
job and option steps (its validation logic moves into the steps/store); `home.page` becomes the
wizard shell. Existing result, manual-flow and intro components are reused and restyled.

## Implementation Phases

| Phase | Scope | Review |
|---|---|---|
| 1 | Theme/tokens/Inter/dark mode + header toggle | M5, axe |
| 2 | Wizard store, stepper, step components, hero, error → step | M1–M4, M8, M10 |
| 3 | Drop zone | M6 |
| 4 | Gauge + banded bars + results restyle | M7, M11 |
| 5 | Responsive/a11y/perf polish | M9, M12, SC-003 |

## Complexity Tracking

No constitution violations to justify.
