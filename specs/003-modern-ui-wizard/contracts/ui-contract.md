# UI Contract: Modern UI & Wizard

This feature exposes no new API; this document fixes the UI behaviours tests rely on.

## Design tokens (`src/styles/_tokens.scss`)

| Token | Light | Dark | Use |
|---|---|---|---|
| `--cv-radius-card` | 16px | 16px | Cards, drop zone |
| `--cv-radius-control` | 10px | 10px | Inputs, buttons |
| `--cv-space-1…6` | 4, 8, 12, 16, 24, 40 px | same | Spacing scale |
| `--cv-shadow-card` | 0 1px 2px rgb(0 0 0/.06), 0 4px 16px rgb(0 0 0/.06) | 0 1px 2px rgb(0 0 0/.4) | Cards |
| `--cv-band-low` | #B3261E (on white 6.5:1) | #F2B8B5 (on #141218 10.9:1) | Score < 50 |
| `--cv-band-medium` | #8A5300 (6.3:1) | #FFB95C (10.9:1) | 50–74 |
| `--cv-band-high` | #1E6B3A (6.5:1) | #8DD9A4 (11.2:1) | ≥ 75 |
| Accent | Material 3 violet palette (primary), magenta (tertiary) | same palettes | Buttons, focus, active step |

Contrast ratios above were computed (WCAG formula) against #FFFFFF (light) and #141218 (dark) surfaces and MUST be re-checked in the
browser (quickstart M5); any token failing 4.5:1 for text or 3:1 for graphics is adjusted.

## Steps

| Step | Heading (h2) | Primary action | Enabled when |
|---|---|---|---|
| HERO | "Make your CV fit the job" (h1) | Get started | always |
| UPLOAD | "Upload your CV" | Next | one valid PDF/DOCX ≤ 5 MB selected |
| JOB | "Paste the job description" | Next | 100–15,000 chars trimmed |
| OPTION | "Choose how to analyze" | Analyze / Create prompt | available option + consent (+ training consent) |
| RUN_WITH_AI | "Run it with your AI" | Get results | answer non-empty (≤ 100,000) |
| RESULTS | "Your CV fit" | Start a new analysis | — |

- Stepper: `<nav aria-label="Progress"><ol>`; current item `aria-current="step"`; completed items are
  buttons; < 600 px shows "Step N of M — {heading}" + progress bar.
- On step change: focus the step `<h2>`; live region text "Step N of M: {heading}".
- Error banner on RESULTS includes "Fix this" per research R4.

## Test hooks (`data-testid`)

`hero-start`, `stepper`, `step-{upload|job|option|run|results}`, `wizard-next`, `wizard-back`,
`dropzone`, `file-preview`, `file-remove`, `score-gauge`, `category-bar-{SKILLS|EXPERIENCE|EDUCATION|KEYWORDS}`,
`theme-toggle`, `fix-this`, `start-over`.
