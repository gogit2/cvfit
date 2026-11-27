# Research: CV Matching & Recruiter Intro

**Feature**: `001-cv-match-intro` | **Date**: 2026-12-01

Technology choices were fixed by the project brief and constitution. This document records the
decisions made inside those boundaries. Versions are "latest patch of the stated line at project
start" and MUST be confirmed when the projects are scaffolded.

## R1. Backend runtime and framework

- **Decision**: Java 21, Spring Boot 3.5.x (latest 3.x), Maven, single module `cvfit-backend`,
  base package `com.cvfit`, layered `controller` / `service` / `client` / `dto` (+ `config`,
  `error`, `extraction`, `scoring`).
- **Rationale**: Mandated by the constitution; 3.5.x is the final, supported 3.x line.
- **Alternatives considered**: Spring Boot 4 (rejected: brief requires Spring Boot 3);
  multi-module Maven (rejected: no second consumer, violates simplicity).

## R2. Document text extraction and format verification

- **Decision**: Apache PDFBox 3.x for PDF and Apache POI 5.x (`XWPFDocument`) for DOCX. Verify real
  format by magic bytes before parsing: `%PDF-` for PDF; ZIP header `PK\x03\x04` plus a
  `word/document.xml` entry for DOCX. Legacy `.doc` is unsupported.
- **Rationale**: Two focused libraries, no Tika auto-detect/parser bundle (large dependency
  surface). Magic-byte check satisfies FR-003.
- **Image-only detection**: if extracted text has fewer than 200 non-whitespace characters, return
  `EMPTY_CV_TEXT` ("no selectable text") — covers scanned PDFs (no OCR in v1).
- **Safety**: Encrypted PDFs → `UNREADABLE_FILE`. Limit DOCX decompressed size (POI
  `ZipSecureFile` min inflate ratio, max entry size) to block zip bombs. Cap extracted text at
  50,000 characters. Parse fully in memory from the multipart bytes; Spring multipart
  `file-size-threshold` set above the max file size so uploads never spill to disk (Principle II).
- **Alternatives considered**: Apache Tika (rejected: heavier, more than needed for 2 formats).

## R3. AI provider access

- **Decision**: Call the Claude Messages API with Spring `WebClient` from a `ClaudeAiClient` that
  implements the `AiClient` interface. Model ID, API key, base URL and timeouts come from
  environment variables (`CVFIT_AI_MODEL`, default `claude-sonnet-5-5`; `ANTHROPIC_API_KEY`).
  Temperature 0 for extraction and matching; 0.7 for intro generation (variation on regenerate).
- **Rationale**: Direct HTTP gives full control over request/response JSON, retries and logging
  redaction; one small client class. Sonnet balances latency (SC-001) and cost.
- **Alternatives considered**: Spring AI (rejected: extra abstraction and auto-config that may log
  prompts; we need only one provider and one call shape); Anthropic Java SDK (viable, but not in
  the approved stack — revisit if the raw client grows).

## R4. Strict JSON output, validation and retry

- **Decision**: Each AI step has a JSON Schema (see `contracts/ai-*.schema.json`) embedded in its
  prompt. If the provider's structured-output feature is available for the configured model, it is
  enabled with the same schema. Responses are parsed with Jackson (`FAIL_ON_UNKNOWN_PROPERTIES`
  on), then validated with Bean Validation on the DTOs. On parse/validation failure: retry up to 2
  times, appending a short "your previous output was invalid: <error category>" note; then throw
  `AI_INVALID_OUTPUT`. Transport errors/timeouts/429/5xx from the provider retry once with
  backoff, then `AI_UNAVAILABLE`.
- **Rationale**: Principle IV (strict JSON, bounded retry, no partial results).
- **Alternatives considered**: networknt json-schema-validator (rejected for v1: Bean Validation on
  DTOs covers the same constraints without a second schema engine).

## R5. Prompt design and prompt-injection resistance

- **Decision**: Three versioned prompt files in `src/main/resources/prompts/`: `extract-v1.md`,
  `match-v1.md`, `intro-v1.md`. User text is wrapped in tagged blocks (`<cv>`, `<job>`,
  `<cvProfile>`, `<jobProfile>`); the system prompt states that tagged content is data and must
  not change rules or schema. The match step receives only the extracted profiles (two-step
  pipeline), never raw text. Output is schema-validated, so injected instructions cannot add
  fields or change score math (score math is in code, see R6).
- **Rationale**: Principles I and IV; FR-019.

## R6. Deterministic scoring (FR-007, FR-007a, SC-008)

- **Decision**: The AI classifies each job requirement as `MET`, `PARTIAL` or `GAP` and supplies
  CV evidence + a one-line note. Everything numeric is computed in code:
  1. **Evidence verification**: normalize both strings (Unicode NFKC, lowercase, collapse
     whitespace, strip punctuation and Arabic diacritics/tatweel) and require the evidence to be a
     substring of the normalized CV text. Unverified `MET`/`PARTIAL` → downgraded to `GAP`
     (`verified=false` kept for diagnostics, not shown as a match). (FR-009)
  2. **Requirement points**: `MET`=1.0, `PARTIAL`=0.5, `GAP`=0. Weight must-have=2, nice=1.
  3. **Category score** (skills, experience, education) = round(100 × Σ(w·points) / Σw). A
     category with no requirements is "not assessed" and excluded.
  4. **Keywords score**: code checks each job keyword against the normalized CV text (whole-word
     match). score = round(100 × found / total). Missing keywords = not found. (FR-012)
  5. **Overall** = round(Σ(categoryWeight × score) / Σ(categoryWeight of assessed categories)),
     weights skills 0.4, experience 0.3, education 0.1, keywords 0.2.
  6. **Cap**: if any must-have requirement is `GAP` after verification, overall = min(overall,
     75) and `capApplied=true` with a reason. (FR-007a)
  7. **Reasons**: per category, one computed reason ("4 of 5 must-have skills met") plus up to 2
     AI-written reasons. (FR-006, Principle III)
- **Rationale**: Scores become reproducible given the same classifications; variance is limited
  to the AI's classification, run at temperature 0.
- **Alternatives considered**: AI returns category scores directly (rejected: non-deterministic,
  violates Principle III).

## R7. Stateless intro regeneration (FR-015)

- **Decision**: `POST /api/v1/analyses` returns the `CandidateProfile` and `JobProfile`. The web
  client holds them in memory (signals) and sends them to `POST /api/v1/intros` to regenerate.
  Nothing is stored server-side. Profiles in the request are size-limited and validated.
- **Rationale**: Principle VI (stateless) and SC-002 (regenerate < 10 s: one AI call, no
  extraction).
- **Trade-off**: A client could edit the profile it sends; this only affects that user's own
  output and is accepted.

## R8. Rate limiting

- **Decision**: Bucket4j in-memory buckets keyed by client IP (honouring `X-Forwarded-For` only
  from configured trusted proxies). Analyses: 10/hour/IP; intros: 30/hour/IP. Both configurable.
  Exceeded → 429 `RATE_LIMITED` with `Retry-After` header and `retryAfterSeconds` in the body.
- **Rationale**: FR-023, cost control. In-memory is enough for a single instance.
- **Alternatives considered**: Redis-backed buckets (deferred until horizontal scaling).

## R9. Errors

- **Decision**: Spring `ProblemDetail` (RFC 7807) via a `@RestControllerAdvice`, with extension
  properties `code` (stable enum) and `retryAfterSeconds` where relevant. Full list in
  `contracts/openapi.yaml`. Messages never include file content, stack traces or provider
  details. (Principle VII)

## R10. Privacy-safe logging

- **Decision**: Log only request ID, endpoint, status, error code, durations, file size/type,
  text lengths and AI token counts. No request/response body logging (WebClient wiretap off,
  Spring `logging.level` for HTTP clients ≤ INFO). Exceptions from parsing/AI are mapped and
  logged by type and message category only. A test appender asserts that a known canary string in
  test CVs never appears in logs. (Principle II, SC-006)

## R11. Frontend

- **Decision**: Angular (current stable major at scaffold time, 21+) project `cvfit-web`:
  standalone components, signals for state, zoneless change detection (CLI default), Angular
  Material + CDK `BreakpointObserver` for responsive layout (FR-021a, min width 360 px), `dir="rtl"`
  on Arabic intro text (FR-017), Clipboard via CDK `Clipboard` (FR-016). Accessibility target:
  WCAG 2.1 AA (Material components, labelled controls, focus management on results/errors).
- **Testing**: Jest via `jest-preset-angular`, as named in the brief. Note: current Angular CLI
  defaults to Vitest and Karma is deprecated; if the team prefers the CLI default, Vitest is an
  equivalent drop-in and does not change any design decision.
- **Alternatives considered**: NgRx (rejected: signals are enough for one-page state); Karma
  (rejected: deprecated).

## R12. Backend testing

- **Decision**: JUnit 5 + Mockito + AssertJ for units (extraction, scoring, evidence verification,
  JSON parsing/retry with a mocked `AiClient`); `@SpringBootTest` + MockMvc integration tests for
  every endpoint and error code, with a `FakeAiClient` bean returning fixture JSON. Fixture files:
  valid PDF, valid DOCX, scanned PDF, encrypted PDF, renamed `.txt`→`.pdf`, 6 MB file. No real AI
  calls in automated tests (Principle V). An optional, manually run `@Tag("live-ai")` smoke test
  is excluded from the default build.

## R13. API documentation, CORS, limits

- **Decision**: springdoc-openapi 2.x serves `/v3/api-docs` and Swagger UI (UI disabled in
  production profile). CORS allows only origins from `CVFIT_ALLOWED_ORIGINS`. Multipart max file
  5 MB, max request 6 MB. Job description 100–15,000 chars via Bean Validation.

## R14. Performance budget (SC-001, SC-002)

- **Decision**: AI read timeout 25 s per call; extraction ≈ 8–12 s and matching ≈ 8–12 s expected
  with Sonnet at temperature 0 and compact JSON. Analysis endpoint p90 target < 30 s; retries may
  exceed this (acceptable: SC-001 is a 90th-percentile target). Intro regenerate = one call, target
  < 10 s. The UI shows a progress state with step labels ("Reading your CV…", "Matching…").
