# Data Model: Modern UI & Step-by-Step Wizard

Frontend state only. Nothing new is sent to the server (FR-016).

## WizardStep (enum)

`HERO`, `UPLOAD`, `JOB`, `OPTION`, `RUN_WITH_AI` (manual options only), `RESULTS`.

## WizardState (in memory, signals)

| Field | Type | Rules |
|---|---|---|
| current | WizardStep | Starts at `HERO` on every fresh load |
| visibleSteps | WizardStep[] (derived) | `[UPLOAD, JOB, OPTION, RESULTS]`; inserts `RUN_WITH_AI` before `RESULTS` when the selected option kind is `MANUAL` |
| completed | Set<WizardStep> (derived) | A step is completed when its validity is true and the user moved past it |
| canProceed(step) | boolean (derived) | UPLOAD: valid file selected; JOB: trimmed length 100–15,000; OPTION: option available + consent (+ training consent if required); RUN_WITH_AI: answer non-empty |
| busy | boolean | true while a server analysis/prompt request runs; navigation disabled |

Existing `AnalysisStore` fields (file, job description, options, consents, intro options, manual
prompt, pasted answer, result, errors) remain the single source of truth; the wizard reads them.

### Transitions

```text
HERO ──Get started──► UPLOAD ──Next──► JOB ──Next──► OPTION ──Analyze──────────────► RESULTS
                                                         └─Create prompt─► RUN_WITH_AI ─Submit─► RESULTS
Back / stepper click: to any completed earlier step (data kept)
Edit CV or job after prompt created ──► manual prompt + pasted answer cleared (FR-005)
Error after submit ──Fix this──► step per research R4
Start a new analysis ──► reset AnalysisStore + WizardState ──► UPLOAD
```

## SelectedFilePreview (derived)

| Field | Type | Rules |
|---|---|---|
| name | string | As provided by the browser |
| sizeLabel | string | B / KB (1 decimal under 10) / MB (1 decimal) |
| typeLabel | `PDF` \| `Word` | From extension/MIME |

## ThemePreference (stored on device)

| Field | Type | Rules |
|---|---|---|
| value | `light` \| `dark` \| `system` | Key `cvfit.theme`; default `system`; storage errors ignored |

## ScoreBand (presentation)

`LOW` (< 50), `MEDIUM` (50–74), `HIGH` (≥ 75); `NOT_ASSESSED` when score is null.
