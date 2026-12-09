---

description: "Task list for Analysis Options (002-analysis-options)"
---

# Tasks: Analysis Options

**Input**: Design documents from `/specs/002-analysis-options/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/openapi-delta.yaml,
contracts/manual-answer.md, quickstart.md

**Tests**: REQUIRED (constitution v1.1.0 Principle V: tests per provider client against a mocked
HTTP server; manual-mode tests for valid, invalid and fabricated answers). Write tests first and
confirm they fail. No live AI in automated tests.

**Organization**: By user story; backend tasks before web tasks within each story.

## Format: `[ID] [P?] [Story] Description`

## Path Conventions

- `BE/` = `cvfit-backend/src/main/java/com/cvfit/`
- `BE-RES/` = `cvfit-backend/src/main/resources/`
- `BE-TEST/` = `cvfit-backend/src/test/java/com/cvfit/`
- `WEB/` = `cvfit-web/src/app/`

---

## Phase 1: Setup

- [X] T001 Add option, Gemini and manual settings to `BE-RES/application.yml`: `cvfit.options.enabled=${CVFIT_OPTIONS_ENABLED:claude,manual,open-in-claude}`, `cvfit.options.default=${CVFIT_OPTIONS_DEFAULT:}`, `cvfit.gemini.api-key=${GEMINI_API_KEY:}`, `cvfit.gemini.model=${CVFIT_GEMINI_MODEL:<verified current flash model id>}`, `cvfit.gemini.base-url=${CVFIT_GEMINI_BASE_URL:https://generativelanguage.googleapis.com}`, `cvfit.gemini.timeout-seconds=60`, `cvfit.gemini.training-use=${CVFIT_GEMINI_TRAINING_USE:true}`, `cvfit.rate.manual-per-hour=${CVFIT_RATE_MANUAL_PER_HOUR:30}`; keep `cvfit.ai.provider` as legacy fallback for the default option (research R1)
- [X] T002 [P] Verify the current Gemini flash model ID with `GET https://generativelanguage.googleapis.com/v1beta/models` (needs a key; if unavailable, use the ID from the official structured-output docs example) and record it in `specs/002-analysis-options/research.md` R4 and the T001 default
- [X] T003 [P] Update `cvfit-backend/.env.example` and `cvfit-backend/.env` with the new variables (`CVFIT_OPTIONS_ENABLED`, `CVFIT_OPTIONS_DEFAULT`, `GEMINI_API_KEY`, `CVFIT_GEMINI_MODEL`, `CVFIT_GEMINI_TRAINING_USE`, `CVFIT_RATE_MANUAL_PER_HOUR`); `.env` keeps current values plus `CVFIT_OPTIONS_ENABLED=local,manual,open-in-claude`

---

## Phase 2: Foundational (blocks all stories)

### Backend

- [X] T004 [P] Create `BE/options/AnalysisOptionId.java` enum `CLAUDE, LOCAL, GEMINI, MANUAL, OPEN_IN_CLAUDE` with config keys `claude, local, gemini, manual, open-in-claude`, `kind()` (`SERVER` for CLAUDE/LOCAL/GEMINI, else `MANUAL`) and `provider()` mapping CLAUDE→`CLAUDE`, LOCAL→`OLLAMA`, GEMINI→`GEMINI`
- [X] T005 [P] Create `BE/config/OptionsProperties.java` (`@ConfigurationProperties("cvfit.options")`: `List<String> enabled`, `String default`) and `BE/config/GeminiProperties.java` (`apiKey`, `model`, `baseUrl`, `timeoutSeconds`, `trainingUse`); add `manualPerHour` to `CvfitProperties.Rate` (default 30)
- [X] T006 Add `String providerId()` and `boolean isReachable()` (≤ 5 s, never throws) to `BE/client/AiClient.java`; remove `@ConditionalOnProperty` from `BE/client/ClaudeAiClient.java` and `BE/client/OllamaAiClient.java` so both are always beans; implement `isReachable()` — Claude: `GET /v1/models` with key (false if key blank); Ollama: `GET /api/tags` and configured model listed
- [X] T007 Create `BE/client/AiClientRegistry.java`: map providerId → client; `forOption(AnalysisOptionId)` throws `CvfitException(OPTION_NOT_ENABLED)` for manual or unknown ids
- [X] T008 Change `BE/client/StructuredAiCaller.java` `call(...)` to take the `AiClient` to use as first argument; update callers
- [X] T009 Add error codes to `BE/error/ErrorCode.java`: `OPTION_NOT_ENABLED` 400, `TRAINING_CONSENT_REQUIRED` 400, `MANUAL_ANSWER_EMPTY` 400, `MANUAL_ANSWER_TOO_LONG` 400, `MANUAL_ANSWER_INVALID` 422, each with a plain-language message; add optional `option` and `reason` properties to `CvfitException` and `BE/error/ProblemFactory.java` (`reason` ∈ `NOT_JSON, MISSING_FIELDS, UNKNOWN_REQUIREMENT, INCOMPLETE_ASSESSMENTS, INTRO_LINES`)
- [X] T010 Create `BE/options/OptionCatalog.java`: builds the enabled `AnalysisOption` list from `OptionsProperties` (unknown keys logged and ignored; server options whose provider is not configured — Claude without key, Gemini without key — logged at startup and treated as disabled); metadata per data-model.md (`name`, `description`, `kind`, `recipient`, `requiresTrainingConsent` = GEMINI && `trainingUse`); `defaultOption()` = configured default if enabled, else legacy `cvfit.ai.provider` mapping, else first enabled; `require(id)` throws `OPTION_NOT_ENABLED`
- [X] T011 [P] Create `BE/privacy/ContactRedactor.java` (research R7): replace emails → `[email removed]`, phone numbers (≥ 8 digits after removing spaces, dots, dashes, parentheses, leading `+`; Arabic-Indic digits normalised first; not a year or year range like `2018 - 2020`) → `[phone removed]`, URLs (`http(s)://…`, `www.…`, `linkedin.com/…`, `github.com/…`) → `[link removed]`
- [X] T012 Update test support: `BE-TEST/support/FakeAiClient.java` gains a configurable `providerId` and `reachable` flag; `BE-TEST/support/TestAiConfig.java` registers a `@Primary AiClientRegistry` whose every provider resolves to the shared `FakeAiClient`
- [X] T013 [P] Tests: `BE-TEST/unit/ContactRedactorTest.java` (emails, international/local/Arabic-Indic phones, URLs, LinkedIn/GitHub handles; years, date ranges, short numbers and "1M requests" untouched); `BE-TEST/unit/OptionCatalogTest.java` (enabled parsing, unknown key ignored, misconfigured provider disabled, default resolution order, training consent flag); `BE-TEST/unit/AiClientRegistryTest.java`
- [X] T014 Apply `ContactRedactor` in `BE/service/AnalysisService.java` right after text extraction so prompts and evidence verification use the redacted text (FR-009a); extend `BE-TEST/unit/AnalysisServiceTest.java` to assert the extract prompt contains no email/phone from a fixture CV that has them (add contact lines to a new `FixtureFactory.cvWithContactsPdf()`)

### Web

- [X] T015 [P] Extend `WEB/core/api.models.ts` with `AnalysisOptionId`, `AnalysisOption`, `ManualPrompt`, `ManualAnalysisRequest`, new `ErrorCode` values, and `AnalysisResult.option` / `unverifiedCitations` per `contracts/openapi-delta.yaml`
- [X] T016 [P] Add messages for the five new codes to `WEB/core/error-messages.ts` (e.g., `MANUAL_ANSWER_INVALID` + reason `NOT_JSON` → "We couldn't find the answer's data. Copy the AI's entire answer, including the opening { and closing }."), and an option-aware variant for `AI_UNAVAILABLE` ("{option} is busy or over its limit. Choose another option.")

**Checkpoint**: `mvn verify` and `npm test` green; behaviour unchanged except redaction

---

## Phase 3: User Story 1 — Choose which AI analyzes my CV (Priority: P1) 🎯 MVP

**Goal**: Option picker with availability, recipient-specific consent, per-analysis provider routing, option shown on results.

**Independent Test**: quickstart A1, A2, A3, A5.

### Tests (first)

- [X] T017 [P] [US1] `BE-TEST/unit/AvailabilityServiceTest.java`: reachable/unreachable per provider via `FakeAiClient`; manual options always available; a check slower than 5 s → unavailable; results cached 30 s (inject a clock)
- [X] T018 [P] [US1] `BE-TEST/integration/OptionsControllerIT.java`: `GET /api/v1/options` lists only enabled options with fields from data-model.md, exactly one `isDefault`, unavailable option has `available=false` + `unavailableReason`, default moves to an available option
- [X] T019 [P] [US1] Extend `BE-TEST/integration/AnalysisControllerIT.java` and `IntroControllerIT.java`: `option=LOCAL` routes to that provider (assert via FakeAiClient provider id), response `option` field set, `unverifiedCitations` present; disabled option → 400 `OPTION_NOT_ENABLED` with no AI call; `option=MANUAL` on `/analyses` → 400 `OPTION_NOT_ENABLED`; missing `option` → default option
- [X] T020 [P] [US1] `BE-TEST/client/ClaudeAiClientTest.java` and `OllamaAiClientTest.java`: `isReachable()` true/false against MockWebServer; Ollama false when model not in `/api/tags`

### Backend

- [X] T021 [US1] Create `BE/options/AvailabilityService.java`: parallel `isReachable()` per enabled server option, 5 s timeout each, cache 30 s; and `BE/options/OptionsController.java` `GET /api/v1/options` returning `List<AnalysisOption>` (record in `BE/dto/AnalysisOption.java`) with `isDefault` on the default option if available, else the first available
- [X] T022 [US1] Add `option` (optional; default = `OptionCatalog.defaultOption()`) to `BE/controller/AnalysisController.java` multipart and `BE/dto/IntroRequest.java`; resolve via `OptionCatalog.require` (server kind only) and pass the client from `AiClientRegistry` into `AnalysisService`/`IntroService`; on provider failure attach `option` to the thrown `CvfitException`
- [X] T023 [US1] Add `option` and `unverifiedCitations` to `BE/dto/AnalysisResult.java`; set them in `BE/service/AnalysisService.java` (count of MET/PARTIAL downgraded by evidence verification)
- [X] T024 [US1] Update `cvfit-backend/src/main/resources/application.yml`/`OllamaAiClient`/`ClaudeAiClient` logging to include `option` in "AI call" lines (no content)

### Web

- [X] T025 [P] [US1] Add `getOptions()` to `WEB/core/api.service.ts`; add `options`, `selectedOption` signals and `loadOptions()` to `WEB/core/analysis.store.ts`; send `option` with analyze and regenerate requests
- [X] T026 [US1] Create `WEB/features/option-picker/option-picker.component.ts` (+ html/scss): Material radio cards with name + description; unavailable ones disabled with "Currently unavailable" and reason; preselect the default; emits selection
- [X] T027 [US1] Update `WEB/features/input-form/input-form.component.ts`: include the picker; consent text names `selected.recipient` (local: "stays on the CVFit server"); mention contact details are removed; reset consent when the option changes (FR-007)
- [X] T028 [US1] Update `WEB/features/results/score-summary/score-summary.component.ts` to show "Analyzed with {option name}"; error banner uses the option-aware `AI_UNAVAILABLE` message
- [X] T029 [P] [US1] Jest specs: `WEB/features/option-picker/option-picker.component.spec.ts` (disabled unavailable, default preselected), extend `input-form.component.spec.ts` (recipient text, consent reset on change), `api.service.spec.ts` (`option` part sent)

**Checkpoint**: US1 works end to end with Claude/Local

---

## Phase 4: User Story 2 — Use my own AI by copying a prompt (Priority: P2)

**Goal**: Stateless copy-paste flow producing normal results from a pasted answer.

**Independent Test**: quickstart A6–A9, A11, A12.

### Tests (first)

- [X] T030 [P] [US2] Fixtures in `cvfit-backend/src/test/resources/fixtures/manual/`: `answer-valid.json` (combined schema), `answer-in-fences.txt`, `answer-with-prose.txt` (text before/after one JSON object), `answer-two-objects.txt`, `answer-prose-only.txt`, `answer-missing-fields.json`, `answer-unknown-requirement.json`, `answer-missing-assessment.json`, `answer-fabricated-evidence.json`, `answer-extra-score-field.json`, `answer-wrong-intro-lines.json`, `intro-answer-valid.txt`
- [X] T031 [P] [US2] `BE-TEST/unit/ManualAnswerParserTest.java`: valid; fenced; prose around one object accepted; two objects → `NOT_JSON`; prose only → `NOT_JSON`; missing fields → `MISSING_FIELDS`; unknown requirement → `UNKNOWN_REQUIREMENT`; missing assessment → `INCOMPLETE_ASSESSMENTS`; wrong intro lines → `INTRO_LINES`; extra `score` field ignored
- [X] T032 [P] [US2] `BE-TEST/unit/ManualAnalysisServiceTest.java`: valid answer → same scores as server pipeline for the same assessments; fabricated evidence → gap + `unverifiedCitations=1`; scores in answer ignored; uses `ScoringService`/`EvidenceVerifier` unchanged
- [X] T033 [P] [US2] `BE-TEST/integration/ManualControllerIT.java`: `POST /manual-prompts` returns prompt containing `<cv>`, redacted text (no fixture email/phone), the job description and intro options; no AI call made; same file/JD/consent errors as `/analyses`; `POST /manual-analyses` valid → 200 `AnalysisResult` with `option=MANUAL`; empty answer → `MANUAL_ANSWER_EMPTY`; 100,001 chars → `MANUAL_ANSWER_TOO_LONG`; invalid → 422 with `reason`; `cvText` < 200 non-whitespace chars or > 50,000 → 400; option `MANUAL` disabled → `OPTION_NOT_ENABLED`; manual intro prompt + intro answer endpoints; rate limit bucket `manual-per-hour`; `LogCapture` asserts no CV/answer text in logs

### Backend

- [X] T034 [P] [US2] Write `BE-RES/prompts/manual-v1.md` per `contracts/manual-answer.md` (single combined prompt; all truthfulness/language/intro rules from `extract-v1.md` and `match-v1.md`; data-only `<cv>`/`<job>`; combined schema; "Reply with a single JSON code block and nothing else"); add to `PromptLoader.PROMPT_IDS`
- [X] T035 [P] [US2] Write `BE-RES/prompts/manual-intro-v1.md` (mirrors `intro-v1.md`, JSON `{"text": "…"}` only); add to `PromptLoader.PROMPT_IDS`
- [X] T036 [P] [US2] DTOs in `BE/dto/`: `ManualPrompt` (`prompt`, `cvText`, `introOptions`, `claudeDesktopUrl`, `claudeWebUrl`, `promptChars`), `ManualAnalysisRequest` (`option`, `cvText` "≤ 50,000", `introOptions`, `answer` "1–100,000 chars"), `ManualAnswer` (candidateProfile, jobProfile, assessments, categoryRationales, suggestions, intro — same constraints as 001 DTOs), `ManualIntroPromptRequest`, `ManualIntroRequest` (`answer` "≤ 20,000", `options`)
- [X] T037 [US2] Create `BE/manual/ManualAnswerParser.java`: size checks; strip fences; locate single balanced top-level `{…}`; lenient mapper (unknown fields ignored, required enforced); Bean Validation; cross-checks reused from `AnalysisService.matchViolation` (extract to a shared `BE/service/MatchValidator.java`); throws `MANUAL_ANSWER_INVALID` with `reason`
- [X] T038 [US2] Create `BE/manual/ManualPromptService.java`: validate JD, extract + redact CV text, render `manual-v1` with intro option vars, build `claudeDesktopUrl` (`claude://claude.ai/new?q=<urlencoded>` when prompt ≤ 12,000 chars, else `claude://claude.ai/new`) and `claudeWebUrl` (`https://claude.ai/new`)
- [X] T039 [US2] Create `BE/manual/ManualAnalysisService.java`: parse answer, verify evidence against normalized `cvText` (reuse the verification/scoring part of `AnalysisService`, extracted to `BE/service/ResultAssembler.java` so both paths share it), return `AnalysisResult` with `option` and `unverifiedCitations`; also manual intro prompt/answer handling
- [X] T040 [US2] Create `BE/manual/ManualController.java`: `POST /api/v1/manual-prompts` (multipart; consent required; option ∈ MANUAL/OPEN_IN_CLAUDE and enabled), `POST /api/v1/manual-analyses`, `POST /api/v1/manual-prompts/intro`, `POST /api/v1/manual-intros`; OpenAPI annotations per delta contract
- [X] T041 [US2] Extend `BE/ratelimit/RateLimitFilter.java` with a shared bucket for the four manual paths using `cvfit.rate.manual-per-hour`

### Web

- [X] T042 [P] [US2] Add `createManualPrompt`, `createManualAnalysis`, `createManualIntroPrompt`, `createManualIntro` to `WEB/core/api.service.ts`; manual state in `WEB/core/analysis.store.ts` (`manualPrompt`, `manualStatus`, `manualError`; `cvText` held in memory only)
- [X] T043 [US2] Create `WEB/features/manual-flow/manual-flow.component.ts` (+ html/scss): numbered steps; read-only prompt textarea + Copy (CDK Clipboard, snackbar; textarea stays selectable if clipboard blocked); answer textarea with live counter (max 100,000) and Submit; errors inline via `error-messages.ts`; on success shows normal results
- [X] T044 [US2] Update `WEB/features/input-form/input-form.component.ts` and `WEB/features/home/home.page.ts`: manual options submit to `createManualPrompt` and show `manual-flow`; consent text "CVFit reads your file only to build the prompt (nothing stored). You will send the prompt to your own AI; CVFit does not send it."
- [X] T045 [US2] Results: show "{n} citation(s) could not be verified in your CV and were treated as gaps" when `unverifiedCitations > 0` in `WEB/features/results/score-summary/score-summary.component.ts`
- [X] T046 [US2] Intro panel: for manual results, Regenerate shows a copy/paste mini-flow (prompt from `createManualIntroPrompt`, answer to `createManualIntro`) in `WEB/features/intro-panel/intro-panel.component.ts`
- [X] T047 [P] [US2] Jest specs: `manual-flow.component.spec.ts` (copy, counter, submit, error kept on step), store spec (manual state cleared on reset; no Web Storage), intro-panel manual regenerate

**Checkpoint**: US2 works with no server-side provider enabled

---

## Phase 5: User Story 3 — Open the prompt in Claude (Priority: P3)

**Goal**: Copy + open Claude desktop (prefilled when short) or web.

**Independent Test**: quickstart A10.

- [X] T048 [P] [US3] Extend `BE-TEST/integration/ManualControllerIT.java`: prompt ≤ 12,000 chars → `claudeDesktopUrl` starts with `claude://claude.ai/new?q=` and decodes to the prompt; longer → `claude://claude.ai/new` without `q`; `claudeWebUrl` = `https://claude.ai/new`; `option=OPEN_IN_CLAUDE` accepted
- [X] T049 [US3] Add "Open Claude app" and "Open Claude in browser" buttons to `WEB/features/manual-flow/manual-flow.component.html`: both copy the prompt first; app button navigates to `claudeDesktopUrl`; browser button opens `claudeWebUrl` in a new tab (`noopener`); message: "Prompt copied. Paste it into Claude (it may already be filled in), then copy Claude's full answer back here."; when option is `OPEN_IN_CLAUDE` these buttons are primary
- [X] T050 [P] [US3] Jest: buttons copy first, correct URLs, new-tab attributes, prefilled vs paste message

---

## Phase 6: User Story 4 — Analyze with Google Gemini (Priority: P3)

**Goal**: Gemini provider with training-use consent.

**Independent Test**: quickstart A4 (MockWebServer) and optional live run.

- [X] T051 [P] [US4] `BE-TEST/client/GeminiAiClientTest.java` (MockWebServer): request path `/v1beta/models/{model}:generateContent`, header `x-goog-api-key`, body has `systemInstruction`, `contents`, `generationConfig.responseMimeType=application/json`, temperature, `maxOutputTokens`; text joined from `candidates[0].content.parts[*].text`; 429/503 retried once then `AI_UNAVAILABLE`; 400 not retried; provider error message logged without prompt text; `isReachable()` via `GET /v1beta/models/{model}`; key never logged
- [X] T052 [P] [US4] Extend `AnalysisControllerIT.java`/`IntroControllerIT.java`: `option=GEMINI` with `training-use=true` and no `trainingConsent=true` → 400 `TRAINING_CONSENT_REQUIRED`, no AI call; with consent → 200; `training-use=false` → consent not required
- [X] T053 [US4] Create `BE/client/GeminiAiClient.java` per research R4 (WebClient, timeout from `GeminiProperties`, retry once on 429/5xx, logs provider/option/status/duration/token counts only)
- [X] T054 [US4] Enforce `trainingConsent` in `BE/controller/AnalysisController.java` (multipart part `trainingConsent`) and `BE/controller/IntroController.java` (`IntroRequest.trainingConsent`) when `OptionCatalog` says the option requires it
- [X] T055 [US4] Web: in `WEB/features/input-form/input-form.component.ts`, when `selected.requiresTrainingConsent`, show a second unticked checkbox "I agree that Google may use my CV and the job description to improve its products (Gemini free tier)"; Analyze disabled until ticked; reset on option change; send `trainingConsent=true`; the intro panel sends it for regeneration
- [X] T056 [P] [US4] Jest: training checkbox appears only for that option, blocks Analyze, resets on change, sent in requests

---

## Phase 7: Polish & Cross-Cutting

- [X] T057 Merge `contracts/openapi-delta.yaml` into `specs/001-cv-match-intro/contracts/openapi.yaml` (bump `info.version` to 1.1.0, add new paths/schemas/codes) and update `BE-TEST/integration/ApiContractIT.java` (paths, response codes, `Problem.code` enum)
- [X] T058 [P] Update `README.md`: analysis options, new env vars, Gemini free-tier privacy note, manual flow
- [X] T059 [P] Privacy check: extend `BE-TEST/integration/LogPrivacyIT.java` to cover `/options`, manual endpoints and a Gemini (MockWebServer-free, FakeAiClient) run with canary CV/answer text
- [ ] T060 Run quickstart A1–A13 manually and record results in `specs/002-analysis-options/checklists/validation-run.md` (A7 needs two chat AIs; A4/A5 live parts need keys — record "not run" with reason if unavailable)

---

## Dependencies & Execution Order

- Setup (T001–T003) → Foundational (T004–T016) → stories.
- **US1** depends on Foundational only. **US2** depends on Foundational (and T036's shared `MatchValidator`/`ResultAssembler` refactors touch `AnalysisService` — do T037/T039 after T023). **US3** depends on US2 (manual-flow component and `ManualPrompt`). **US4** depends on US1 (option routing, consent UI).
- Key chains: T006→T007→T008→T022; T009→T010→T021; T011→T014; T034+T036→T037→T039→T040; T043→T049; T053→T054→T055.

### Parallel opportunities

- Foundational: T004, T005, T011, T013, T015, T016.
- US1: T017–T020 together; T025 alongside backend tasks.
- US2: T030–T036 together; T042 alongside backend.
- US3 and US4 can proceed in parallel after US2/US1 respectively.

## Parallel Example: User Story 2

```bash
Task: "ManualAnswerParserTest in cvfit-backend/src/test/java/com/cvfit/unit/ManualAnswerParserTest.java"
Task: "manual-v1.md prompt in cvfit-backend/src/main/resources/prompts/manual-v1.md"
Task: "Manual DTOs in cvfit-backend/src/main/java/com/cvfit/dto/"
Task: "Manual API methods in cvfit-web/src/app/core/api.service.ts"
```

## Implementation Strategy

1. **MVP = Setup + Foundational + US1**: users can pick Claude or Local, with availability and
   redaction. Review.
2. **+ US2**: free "use your own AI" path that works with no provider configured. Review.
3. **+ US3, US4** in parallel. Review.
4. Polish: contract merge, docs, privacy test, manual validation.

## Notes

- Never send CV/JD to a provider for manual options; never log CV/JD/answer content.
- Treat pasted answers as untrusted; scoring always in code.
- Do not report unrun live checks as passed.
