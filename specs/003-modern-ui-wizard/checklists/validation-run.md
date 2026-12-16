# Validation Run: Modern UI & Step-by-Step Wizard (003)

**Date**: 2026-12-02 | **Scope**: `cvfit-web/` only | **Environment**: Node 22.23.5 (nvm), Linux,
Jest 30 + jest-preset-angular 17 (jsdom), Angular CLI 22.3 production build.

This record separates what was verified automatically from the manual browser checks in
[quickstart.md](../quickstart.md). Nothing below is reported as passed unless it was run.

## Automated checks (run)

| Check | Command | Result |
|---|---|---|
| Unit/component tests | `npm test` (`jest`) | **17 suites, 192 tests, all passed** (baseline before the feature: 9 suites / 111 tests) |
| Spec type-check | `npx tsc -p tsconfig.spec.json --noEmit` | Passed (exit 0) |
| Production build | `npx ng build` | **Succeeded, no budget warnings** |
| Initial bundle (T039) | from `ng build` | **321.48 kB raw** (main 308.38 kB + styles 13.10 kB), ≈ 86.93 kB estimated transfer; budget warning 400 kB / error 500 kB |
| Accessibility (SC-003, jsdom) | `jest-axe` 11 (axe-core 4.12) inside the specs | 0 violations on: hero, upload (empty, error, preview), job, option (default + Gemini training consent), run with your AI, results, in both `data-theme=light` and `data-theme=dark`; also stepper (full + compact), drop zone, score gauge, category bars, theme toggle |

Notes on the automated checks:

- jsdom cannot compute color contrast or layout; axe's `color-contrast` rule cannot be evaluated
  there, so the "both themes" axe runs check structure/ARIA only. Contrast must be checked in a
  browser (M5). The band colors are the pre-computed values from `contracts/ui-contract.md`.
- Existing 001/002 coverage was migrated, not dropped: the former `home.page.spec.ts` assertions now
  live in `features/wizard/wizard.component.spec.ts`; the former `input-form.component.spec.ts`
  assertions are split across `wizard/upload-step`, `wizard/job-step` and `wizard/option-step`
  specs (consent texts, contact-removal note, privacy link, training consent, option reset,
  manual consent text, options error + retry, file/JD bounds, consent reset after submit).
- FR-016 (requests unchanged) is covered by unit tests asserting the exact `ApiService.analyze`
  arguments and the unchanged `api.service.spec.ts`; it was not checked against a live backend.

## Manual browser checks (quickstart M1–M12)

None of the manual checks were performed in this run: the implementation was done in a
terminal-only session without an interactive browser, screen reader, or Lighthouse, and no backend
was exercised.

| # | Scenario | Status | Reason / what automated tests cover instead |
|---|---|---|---|
| M1 | Fresh load shows hero | Not run | No browser. Covered in jsdom by `wizard.component.spec.ts` (hero text, 3 steps, Get started). |
| M2 | Full run with a server option; results identical (SC-005) | Not run | No browser/backend. Request arguments asserted in unit tests only. |
| M3 | Full run with "Use your own AI"; edit after prompt clears it | Not run | No browser/backend. Covered in jsdom (run step appears, FR-005 clearing). |
| M4 | Back / stepper navigation keeps data | Not run | No browser. Covered in jsdom (Back, stepper buttons, future steps not clickable). |
| M5 | Light/Dark/System toggle, reload persistence, contrast | Not run | No browser; contrast cannot be measured in jsdom. Storage/`data-theme` logic unit-tested. |
| M6 | Drop PDF/DOCX/.txt/6 MB/two files; keyboard Enter | Not run | No browser (real drag-and-drop and OS file dialog not exercised). Simulated events tested in jsdom. |
| M7 | Gauge with/without OS reduced motion | Not run | No browser. Count-up and reduced-motion branch unit-tested with stubbed `matchMedia` and fake timers; CSS animations not observed. |
| M8 | "Fix this" for JOB_DESCRIPTION_TOO_SHORT / UNSUPPORTED_FORMAT / AI_UNAVAILABLE | Not run | No backend. Covered in jsdom with mocked API errors. |
| M9 | 360 / 768 / 1280 px, both themes, no horizontal scroll | Not run | No browser; layout cannot be measured in jsdom. Compact stepper switch tested with a stubbed `BreakpointObserver`. |
| M10 | Screen reader through the flow | Not run | No screen reader. Focus-to-h2 and live-region text asserted in jsdom. |
| M11 | Arabic intro, copy, regenerate (server and manual), RTL in both themes | Not run | No browser/backend. Existing intro-panel specs (RTL attributes, regenerate) still pass. |
| M12 | Lighthouse mobile ≤ 2 s interactive | Not run | No Lighthouse run. Only the bundle size above is known. |

## Items needing human attention

- Run M1–M12 in a browser against a running backend; record results here.
- Verify contrast of the gradient hero title, band colors and drop-zone hover state in both themes.
- Confirm the `@defer`-rendered result cards render with data immediately in the real (zoneless)
  app; in Jest an extra `whenStable()` was needed before the deferred view was change-detected.
- Material Symbols icons are still loaded from Google Fonts (as before); only the text font was
  moved to the self-hosted Inter package.
