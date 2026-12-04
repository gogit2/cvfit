# Data Model: Analysis Options

Extends `specs/001-cv-match-intro/data-model.md`. Nothing is persisted.

## AnalysisOption (operator config → `GET /api/v1/options`)

| Field | Type | Rules |
|---|---|---|
| id | enum `CLAUDE`, `LOCAL`, `GEMINI`, `MANUAL`, `OPEN_IN_CLAUDE` | Unique |
| name | string | e.g., "Claude", "Local model", "Google Gemini", "Use your own AI", "Open in Claude" |
| description | string | One line: who processes the CV, cost/speed note (FR-002) |
| kind | enum `SERVER`, `MANUAL` | `LOCAL`/`CLAUDE`/`GEMINI` = SERVER |
| recipient | string | Shown in the consent notice: "Anthropic (Claude)", "the CVFit server", "Google (Gemini)", "your own AI service" |
| requiresTrainingConsent | boolean | true for GEMINI when `CVFIT_GEMINI_TRAINING_USE=true` (FR-008) |
| available | boolean | Result of the availability check (FR-003a); always true for MANUAL kind |
| unavailableReason | string \| null | Plain-language, no provider internals |
| isDefault | boolean | Exactly one available option is default |

## AnalysisRequest (multipart, extends 001)

New parts: `option` (AnalysisOption id, server kind; default = operator default),
`trainingConsent` (boolean; required `true` when the option requires it).

## IntroRequest (extends 001)

New field: `option` (server-kind id; default = operator default).

## ManualPromptRequest (multipart) → ManualPrompt

Request parts: `cvFile`, `jobDescription`, `consent`, `introOptions`, `option` (`MANUAL` or
`OPEN_IN_CLAUDE`). Same file and job-description rules as 001.

| ManualPrompt field | Type | Rules |
|---|---|---|
| prompt | string | Self-contained; built from `prompts/manual-v1.md`; contains redacted CV text |
| cvText | string | Redacted CV text, ≤ 50,000 chars; held only by the page (FR-021) |
| introOptions | IntroOptions | Echoed |
| claudeDesktopUrl | string | `claude://claude.ai/new?q=…` when prompt ≤ 12,000 chars, else `claude://claude.ai/new` |
| claudeWebUrl | string | `https://claude.ai/new` |
| promptChars | int | Length shown to the user |

## ManualAnalysisRequest (JSON) → AnalysisResult

| Field | Type | Rules |
|---|---|---|
| option | enum | `MANUAL` or `OPEN_IN_CLAUDE`, must be enabled |
| cvText | string | 200–50,000 chars (non-whitespace ≥ 200, same as extraction rule) |
| introOptions | IntroOptions | Required |
| answer | string | 1–100,000 chars; parsed per research R6 |

## ManualAnswer (parsed from `answer`)

`{candidateProfile, jobProfile, assessments, categoryRationales, suggestions, intro}` — field rules
identical to `ExtractionOutput` + `MatchOutput` in 001; extra unknown fields ignored; every
requirement assessed exactly once; intro line count = `introOptions.lines`.

## Manual intro regeneration

- `ManualIntroPromptRequest` `{candidateProfile, jobProfile, options}` → `{prompt}`
- `ManualIntroRequest` `{answer ≤ 20,000 chars, options}` → `IntroParagraph`

## AnalysisResult (extends 001)

| New field | Type | Notes |
|---|---|---|
| option | AnalysisOption id | Which option produced the result (FR-005) |
| unverifiedCitations | int | Matches downgraded because evidence was not found in the CV (FR-020) |

## RedactedCvText (internal)

CV text after `ContactRedactor`: emails → `[email removed]`, phones → `[phone removed]`, links →
`[link removed]`. Used for every prompt and for evidence verification (FR-009a).

## State flow (manual)

```text
form(option=MANUAL) ─POST manual-prompts─► prompt shown (cvText in page memory)
   └─ copy / open Claude ─► user runs AI ─► paste answer ─POST manual-analyses─► AnalysisResult
                                                           └─ invalid ─► error, stay on step
refresh/close ─► all discarded
```
