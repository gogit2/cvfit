# Implementation Plan: Analysis Options

**Branch**: `002-analysis-options` | **Date**: 2026-12-02 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/002-analysis-options/spec.md`

## Summary

Let users choose, per analysis, among operator-enabled options: Claude, Local model (Ollama),
Google Gemini, "Use your own AI" and "Open in Claude". Server-side options share one pipeline via
an `AiClientRegistry` (all `AiClient`s registered at once) plus a cached availability check that
greys out unreachable options. Manual options use a stateless two-call flow: the server builds a
single redacted prompt; the user runs it anywhere and pastes the JSON answer back, which the
server parses leniently, validates with the existing DTOs, verifies against the CV text and scores
in code. Contact details are redacted from CV text for every option. Details:
[research.md](research.md).

## Technical Context

**Language/Version**: Java 21 (backend); TypeScript, Angular 22.3 (frontend) — unchanged

**Primary Dependencies**: unchanged (Spring Boot 3.5.16, WebClient, PDFBox, POI, springdoc,
Bucket4j; Angular Material/CDK). No new libraries: Gemini via plain REST (research R4).

**Storage**: N/A (stateless)

**Testing**: JUnit 5, Mockito, MockWebServer, MockMvc; Jest (unchanged)

**Target Platform**: unchanged; local model needs an Ollama server reachable from the backend

**Project Type**: Web application (backend API + SPA)

**Performance Goals**: options check ≤ 5 s per option, cached 30 s; manual prompt generation and
answer processing < 2 s server time (no AI call); server options as in 001

**Constraints**: CV text redacted before any prompt; pasted answer ≤ 100,000 chars; desktop
prefill only when prompt ≤ 12,000 chars; no server state between manual calls

**Scale/Scope**: 5 options; 4 new endpoints + 2 extended; 1 new UI flow + option picker

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.* Constitution v1.1.0.

| Principle | How the plan complies | Status |
|---|---|---|
| I. Truthfulness | Manual prompt carries the same rules; pasted evidence verified and downgraded to gaps; scores in pasted answers ignored | PASS |
| II. Privacy | Recipient named per option; extra training-use consent for Gemini free tier enforced client- and server-side; manual mode never sends CV to an AI; contact-detail redaction for all options; no storage/logging of CV, JD or answers | PASS |
| III. Explainability | Same scoring + reasons for every option; `unverifiedCitations` surfaced | PASS |
| IV. Reliable AI | All providers behind `AiClient`; two-step pipeline for server options; manual single prompt allowed by v1.1.0; same schema validation; pasted answer = untrusted input with clear errors; per-provider timeouts | PASS |
| V. Testability | MockWebServer tests per client (Gemini new); manual parser tests (valid, invalid, fabricated); no live AI in CI | PASS |
| VI. Stateless & scope | Manual flow keeps `cvText` in the page only; file upload/link answers out of scope | PASS |
| VII. Clear errors | New stable codes + `option`/`reason` properties; UI messages per code | PASS |

**Post-design re-check**: PASS. The 001 `ApiContractIT` will be updated to the merged contract.

## Project Structure

### Documentation (this feature)

```text
specs/002-analysis-options/
├── plan.md, research.md, data-model.md, quickstart.md
├── contracts/openapi-delta.yaml, contracts/manual-answer.md
├── checklists/requirements.md
└── tasks.md            # /speckit-tasks
```

### Source Code (changes)

```text
cvfit-backend/src/main/java/com/cvfit/
├── config/      OptionsProperties (enabled, default), GeminiProperties
├── options/     AnalysisOptionId, OptionCatalog (enabled + metadata),
│                AvailabilityService (cached checks), OptionsController (GET /options)
├── client/      AiClient (+ providerId), AiClientRegistry, GeminiAiClient,
│                ClaudeAiClient/OllamaAiClient (no longer conditional; + health check),
│                StructuredAiCaller (client passed in)
├── privacy/     ContactRedactor
├── manual/      ManualPromptService, ManualAnswerParser, ManualAnalysisService,
│                ManualController (manual-prompts, manual-analyses, manual-prompts/intro, manual-intros)
├── service/     AnalysisService / IntroService (option-aware, redaction, unverified count)
├── dto/         AnalysisResult (+option, unverifiedCitations), IntroRequest (+option),
│                ManualPrompt, ManualAnalysisRequest, ManualAnswer, ...
├── error/       ErrorCode (+5 codes), ProblemFactory (+option, reason)
└── ratelimit/   RateLimitFilter (+manual bucket)
cvfit-backend/src/main/resources/prompts/  manual-v1.md, manual-intro-v1.md

cvfit-web/src/app/
├── core/        api.models.ts / api.service.ts (+options, manual endpoints), analysis.store.ts (+option, manual state), error-messages.ts (+codes)
├── features/
│   ├── option-picker/   radio cards, availability, recipient text
│   ├── input-form/      dynamic consent + training consent; routes to server or manual flow
│   ├── manual-flow/     prompt box, copy, open-in-Claude, steps, answer box, submit
│   ├── results/         option badge, unverified-citation notice
│   └── intro-panel/     copy/paste regeneration for manual results
```

**Structure Decision**: same two projects. New backend packages `options`, `manual`, `privacy`
keep the new logic isolated and unit-testable; the existing layering (controller → service →
client) is unchanged.

## Implementation Phases (backend first, review after each)

| Phase | Scope | Review |
|---|---|---|
| 1 | Registry + options config + `/options` + availability (Claude, Ollama) + option param on analyses/intros + errors | A1–A3, A5 via API |
| 2 | ContactRedactor applied everywhere | A6, redaction unit tests |
| 3 | Manual flow backend (prompt, parser, analysis, intro) | A8, A9 via API; parser tests |
| 4 | Gemini client + training-consent enforcement | A4 via API with MockWebServer; optional live check |
| 5 | Web: option picker, consent, manual flow, open-in-Claude, results/intro changes | A1–A2, A7, A10–A12 |
| 6 | Contract merge, docs, privacy log audit | A13, ApiContractIT |

## Complexity Tracking

No constitution violations to justify.
