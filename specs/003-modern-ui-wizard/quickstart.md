# Quickstart & Validation: Modern UI & Wizard

Contract: [ui-contract.md](contracts/ui-contract.md). State: [data-model.md](data-model.md).

```bash
cd cvfit-web
npm ci && npm test          # Jest incl. jest-axe checks per step, both themes
npx ng build                # must stay within the initial-bundle budget (≤ 400 kB raw)
npm start                   # http://localhost:4200 (backend on :8080 for real runs)
```

## Manual validation

| # | Scenario | Expected |
|---|---|---|
| M1 | Fresh load | Hero with tagline, 3 steps, Get started (FR-001) |
| M2 | Full run with a server option | Upload → Job → Option → Results; Next/Analyze gated; results identical to pre-redesign for the same inputs (SC-005) |
| M3 | Full run with "Use your own AI" | "Run with your AI" step appears; editing CV/job after prompt clears it (FR-005) |
| M4 | Back / stepper navigation | Data kept; future steps not clickable (FR-004) |
| M5 | Light/Dark/System toggle, reload | Choice persists; all screens readable; spot-check contrast with browser devtools (FR-013, FR-014) |
| M6 | Drop PDF, DOCX, .txt, 6 MB, two files; keyboard Enter on drop zone | Preview / clear errors / single-file message / browser opens (FR-012) |
| M7 | Results gauge with and without OS "reduce motion" | Animates ≤ 1.5 s / appears instantly (FR-011) |
| M8 | Trigger JOB_DESCRIPTION_TOO_SHORT via API error, UNSUPPORTED_FORMAT, AI_UNAVAILABLE | "Fix this" opens step 2 / 1 / 3 (FR-006) |
| M9 | 360 / 768 / 1280 px, both themes | No horizontal scroll; compact stepper on 360 (FR-015) |
| M10 | Screen reader (Orca/NVDA) through the flow | Step changes announced; focus on step heading (FR-014) |
| M11 | Arabic intro, copy, regenerate (server and manual) | Unchanged behaviour, RTL in both themes (FR-008) |
| M12 | Lighthouse mobile on production build | Interactive ≤ 2 s on simulated mid-range 4G (SC-006) |
