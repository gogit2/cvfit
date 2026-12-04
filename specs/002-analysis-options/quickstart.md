# Quickstart & Validation: Analysis Options

Contracts: [openapi-delta.yaml](contracts/openapi-delta.yaml),
[manual-answer.md](contracts/manual-answer.md). Data: [data-model.md](data-model.md).
Base setup is unchanged from `specs/001-cv-match-intro/quickstart.md`.

## New configuration (`cvfit-backend/.env`)

| Variable | Example | Purpose |
|---|---|---|
| `CVFIT_OPTIONS_ENABLED` | `claude,local,gemini,manual,open-in-claude` | Options offered |
| `CVFIT_OPTIONS_DEFAULT` | `manual` | Preselected option |
| `GEMINI_API_KEY` | (from Google AI Studio) | Gemini provider |
| `CVFIT_GEMINI_MODEL` | verified current flash model | Gemini model |
| `CVFIT_GEMINI_TRAINING_USE` | `true` (free tier) | Requires the extra consent |
| `CVFIT_RATE_MANUAL_PER_HOUR` | `30` | Manual endpoint limit |

## Automated

```bash
cd cvfit-backend && mvn verify      # all providers mocked (MockWebServer / FakeAiClient)
cd cvfit-web && npm test
```

## Manual validation scenarios

| # | Scenario | Expected |
|---|---|---|
| A1 | Enable `claude,local,manual`; stop Ollama; open form | Local model greyed out "currently unavailable"; another option preselected (FR-003a) |
| A2 | Select each option | Consent text names the right recipient; consent resets on change (FR-006, FR-007) |
| A3 | POST `/analyses` with `option=GEMINI` while Gemini disabled | 400 `OPTION_NOT_ENABLED`, no outbound call (FR-004) |
| A4 | Gemini enabled with `TRAINING_USE=true`; select it | Extra unticked consent naming Google; Analyze disabled until ticked; API without it → 400 `TRAINING_CONSENT_REQUIRED` (FR-008) |
| A5 | Analyze same CV/JD with two server options | Same result shape; `option` shown on results (FR-005, SC-007) |
| A6 | CV with email/phone/LinkedIn; generate manual prompt | Prompt contains `[email removed]` etc., no original values (FR-009a, SC-008) |
| A7 | "Use your own AI": copy prompt into 2 different chat AIs, paste answers | Full results; note first-paste acceptance (SC-004) |
| A8 | Paste prose / truncated answer | `MANUAL_ANSWER_INVALID` with plain-language fix (FR-019) |
| A9 | Paste answer with an invented citation | Requirement shown as gap; "1 citation could not be verified" (FR-020, SC-005) |
| A10 | "Open in Claude" (desktop installed / not installed) | Prompt copied; desktop prefilled when ≤ 12,000 chars; web tab opens with paste instruction (FR-016) |
| A11 | Refresh during manual step | Everything cleared (FR-021) |
| A12 | Regenerate intro after manual result | Short prompt to copy; pasted answer replaces intro only (FR-022) |
| A13 | Check logs after A1–A12 | No CV/JD/answer content (FR-010) |
