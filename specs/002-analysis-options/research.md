# Research: Analysis Options

**Feature**: `002-analysis-options` | **Date**: 2026-12-02

Builds on `specs/001-cv-match-intro/research.md` (R1–R14 still apply). External facts below come
from web research on 2026-12-02 and MUST be re-verified when implementing (marked ⚠).

## R1. Provider routing: many clients at once

- **Decision**: Replace the single conditional `AiClient` bean (`cvfit.ai.provider`) with all
  configured clients registered at once, each exposing a provider id (`CLAUDE`, `OLLAMA`,
  `GEMINI`). An `AiClientRegistry` returns the client for the user's chosen option.
  `StructuredAiCaller` takes the client to use as an argument. `cvfit.ai.provider` is kept only as
  a fallback for the default option (backward compatible with existing `.env` files).
- **Rationale**: FR-001/FR-005 require choosing per analysis; Principle IV keeps every provider
  behind `AiClient`.
- **Alternatives**: one generic HTTP client parameterised by provider (rejected: provider request
  shapes differ too much).

## R2. Which options are offered (operator config)

- **Decision**: `CVFIT_OPTIONS_ENABLED` (comma list from `claude, local, gemini, manual,
  open-in-claude`; default `claude,manual,open-in-claude`) and `CVFIT_OPTIONS_DEFAULT`. A
  server-side option is only enabled if its provider is configured (key present / base URL set);
  misconfigured options are logged at startup and treated as disabled.
- **Rationale**: FR-001, FR-003, FR-004; manual options cost the operator nothing so they are on by
  default.

## R3. Availability check (FR-003a)

- **Decision**: `GET /api/v1/options` returns enabled options with `available` flags. Checks (each
  ≤ 5 s timeout, results cached 30 s to avoid hammering providers on every page load):
  - Claude: `GET /v1/models` with the key (free, no tokens).
  - Local (Ollama): `GET /api/tags`, and the configured model must be listed.
  - Gemini: `GET /v1beta/models/{model}` with the key.
  - Manual options: always available.
- **Limitation**: quota exhaustion (e.g., Gemini free tier daily limit) is not visible from these
  calls; it surfaces after submission as `AI_UNAVAILABLE` naming the option (FR-012).
- **Alternatives**: real test prompt per check (rejected: costs tokens/quota on every page load).

## R4. Google Gemini integration ⚠

- **Decision**: `GeminiAiClient` over WebClient calling
  `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` with
  header `x-goog-api-key`; body `systemInstruction.parts[].text`, `contents[{role:"user",
  parts[{text}]}]`, `generationConfig {temperature, maxOutputTokens, responseMimeType:
  "application/json"}`. Text is read from `candidates[0].content.parts[*].text`; token usage from
  `usageMetadata`. 429/5xx retried once, then `AI_UNAVAILABLE`. Model is configurable
  (`CVFIT_GEMINI_MODEL`); default set to a current "flash" model ID verified against
  `GET /v1beta/models` at implementation time (docs examples show `gemini-3.6-flash`; snapshots
  conflict). **2026-12-02 (T002):** not verified — the models list endpoint requires an API key
  (403 without one) and none is configured; default set to `gemini-3.6-flash` from the official
  docs example. Verify with `GET /v1beta/models?key=…` once a key exists.
- **Free tier and data use** ⚠: Google's Gemini API terms state that content sent to unpaid
  services (including the free API quota) may be used to improve Google's products and may be
  reviewed by humans; paid usage is excluded. Free-tier rate limits exist and change over time.
  Hence `CVFIT_GEMINI_TRAINING_USE=true` (default) triggers the extra consent (FR-008); an
  operator on a paid/billed project sets it to `false`.
- **Rationale**: same JSON-mode + schema validation pattern as Ollama; no SDK dependency.
- Sources: [Gemini API Additional Terms](https://ai.google.dev/gemini-api/terms),
  [Structured outputs](https://ai.google.dev/gemini-api/docs/generate-content/structured-output),
  [Free vs paid tier discussion](https://discuss.ai.google.dev/t/clarification-on-gemini-api-free-tier-vs-paid-tier-after-billing-activation/96995).

## R5. "Open in Claude" ⚠

- **Decision**: Always copy the prompt to the clipboard first. Then:
  - **Desktop app**: open `claude://claude.ai/new?q=<url-encoded prompt>` — documented by Anthropic
    to open a new chat with the prompt prefilled for review; text in `q` is truncated at roughly
    14,000 characters. CVFit prefills only when the prompt is ≤ 12,000 characters; otherwise it opens
    `claude://claude.ai/new` and tells the user to paste.
  - **Web**: open `https://claude.ai/new` in a new tab and tell the user to paste. Browser `?q=`
    prefill is not officially documented and community reports conflict, so it is not relied on.
- **Rationale**: FR-016 ("prefill when the length allows"); clipboard + paste always works.
- Sources: [Open Claude Desktop with a link](https://support.claude.com/en/articles/14729294-open-claude-desktop-with-a-link),
  [URL prompt submission issue report](https://claudeissues.com/issue/8827-bug-submission-of-prompt-via-url-parameter-stopped-working).

## R6. Manual ("bring your own AI") flow — stateless

- **Decision**: two calls, no server state:
  1. `POST /api/v1/manual-prompts` (multipart: file, job description, consent, intro options,
     option) → server extracts + redacts CV text and returns `{prompt, cvText, claudeDesktopUrl,
     claudeWebUrl}`. The page holds `cvText` in memory (FR-021).
  2. `POST /api/v1/manual-analyses` (JSON: `cvText`, `answer`, `introOptions`, `option`) → server
     parses the answer, validates it with the same DTOs and rules as the server-side match step,
     verifies evidence against `cvText`, scores, returns the normal `AnalysisResult`.
- **Answer parsing**: strip code fences; if extra prose surrounds the JSON, take the single
  outermost `{…}` block when exactly one balanced top-level object exists, else
  `MANUAL_ANSWER_INVALID`. Unknown fields such as `score` are ignored for manual answers (lenient
  on extras, strict on required fields), since mainstream chat AIs often add them.
- **Trust**: the client could alter `cvText`; that only affects the user's own result, so it is
  accepted (same reasoning as 001 R7). `cvText` length is capped (50,000 chars).
- **Single combined prompt** `prompts/manual-v1.md`: extraction + matching + intro rules, one JSON
  schema `{candidateProfile, jobProfile, assessments, categoryRationales, suggestions, intro}`,
  instruction to answer with one JSON code block only.
- **Intro regeneration (FR-022)**: `POST /api/v1/manual-prompts/intro` (profiles + options →
  prompt) and `POST /api/v1/manual-intros` (answer + options → validated `IntroParagraph`).

## R7. Contact-detail redaction (FR-009a)

- **Decision**: `ContactRedactor` runs on extracted CV text for every option, before any prompt is
  built and before evidence verification. Patterns: email addresses; phone numbers (international
  and local forms with separators, 8+ digits, Arabic-Indic digits normalised first); URLs
  (`http(s)://…`, `www.…`) and bare profile handles of common networks (`linkedin.com/in/…`,
  `github.com/…`). Each match is replaced by `[email removed]`, `[phone removed]`, `[link
  removed]`.
- **Guard against false positives**: years and date ranges (`2018 - 2020`), and short numbers, are
  not phone numbers (minimum 8 digits after removing separators, and not a 4-digit-year pattern).
- **Rationale**: removed details are never job requirements, so matching is unaffected; verification
  uses the same redacted text, so evidence can never contain them (SC-008).

## R8. Errors and limits

- **New codes**: `OPTION_NOT_ENABLED` (400), `TRAINING_CONSENT_REQUIRED` (400),
  `MANUAL_ANSWER_EMPTY` (400), `MANUAL_ANSWER_TOO_LONG` (400, > 100,000 chars),
  `MANUAL_ANSWER_INVALID` (422, with a `reason` category: `NOT_JSON`, `MISSING_FIELDS`,
  `UNKNOWN_REQUIREMENT`, `INCOMPLETE_ASSESSMENTS`, `INTRO_LINES`). Provider failures keep
  `AI_UNAVAILABLE`/`AI_INVALID_OUTPUT` and add an `option` property so the UI names it (FR-012).
- **Rate limits**: new bucket for manual endpoints, `CVFIT_RATE_MANUAL_PER_HOUR` (default 30).

## R9. Frontend

- **Decision**: option picker (Material radio cards) loaded from `/api/v1/options`; consent text
  built from the selected option; extra training-use checkbox when required; both reset on option
  change (FR-007). Manual flow = new `manual-flow` feature: read-only prompt box + Copy, "Open
  Claude app" / "Open Claude in browser" buttons, numbered steps, answer textarea with counter,
  Submit. Results header shows the option and unverified-citation count. Intro panel switches to
  copy/paste regeneration for manual results.
