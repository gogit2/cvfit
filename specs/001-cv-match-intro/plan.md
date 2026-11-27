# Implementation Plan: CV Matching & Recruiter Intro

**Branch**: `001-cv-match-intro` | **Date**: 2026-12-01 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/001-cv-match-intro/spec.md`

## Summary

Job seekers upload a CV (PDF/DOCX) and paste a job description; CVFit returns an explainable
match score, verified matched requirements, gaps, truthful suggestions, missing keywords and a
2–4 line recruiter intro they can tailor, regenerate and copy. Technical approach: a stateless
Spring Boot API extracts CV text in memory, runs a two-step Claude pipeline (extract → match)
with strict JSON validation and bounded retry, verifies every evidence quote against the CV text
and computes all scores deterministically in code; an Angular + Material responsive web app
presents results and regenerates the intro by sending the returned profiles back. Details:
[research.md](research.md).

## Technical Context

**Language/Version**: Java 21 (backend); TypeScript with Angular current stable, 21+ (frontend)

**Primary Dependencies**: Spring Boot 3.5.x (web, webflux for `WebClient`, validation,
actuator), Apache PDFBox 3.x, Apache POI 5.x, springdoc-openapi 2.x, Bucket4j; Angular Material
+ CDK

**Storage**: N/A — no persistence by design (Principle VI); all processing in memory

**Testing**: JUnit 5, Mockito, AssertJ, Spring MockMvc (AI mocked via `FakeAiClient`); Jest with
`jest-preset-angular` for the web app

**Target Platform**: Linux container/JVM for the API; modern evergreen browsers on phone, tablet
and desktop (≥ 360 px)

**Project Type**: Web application (separate backend API + frontend SPA)

**Performance Goals**: Analysis p90 < 30 s (SC-001); intro regenerate p90 < 10 s (SC-002)

**Constraints**: CV ≤ 5 MB, JD 100–15,000 chars; no CV/JD content on disk or in logs; AI call
timeout 25 s; ≤ 2 retries on invalid AI JSON; WCAG 2.1 AA; English results, EN/AR intro (RTL)

**Scale/Scope**: Single instance MVP; ~10 analyses/hour/IP; 3 UI views (input form, results
dashboard, intro panel) + static privacy page; 2 API endpoints

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How the plan complies | Status |
|---|---|---|
| I. Truthfulness | Extraction is verbatim-only; match step sees profiles only; `EvidenceVerifier` downgrades unverifiable matches to gaps (R6); suggestions limited to REORDER/REPHRASE/HIGHLIGHT/ADD_IF_TRUE; intro prompt restricted to profile facts | PASS |
| II. Privacy | In-memory multipart (no disk spill), no body logging, no name/contact extraction, consent checkbox + privacy notice, canary-string log test (R2, R10) | PASS |
| III. Explainability | Category reasons (computed + AI), deterministic weighted overall, cap reason, evidence per match (R6) | PASS |
| IV. Reliable AI | `AiClient` interface, two-step pipeline, JSON schemas + Bean Validation, ≤ 2 retries, prompts as versioned resources, tagged untrusted input, 25 s timeouts (R3–R5) | PASS |
| V. Testability | Unit + MockMvc tests per endpoint/error code, `FakeAiClient`, fixtures for every error case, no live AI in CI (R12) | PASS |
| VI. Stateless & scope | No DB, no accounts; intro regeneration via client-held profiles (R7); only spec'd features | PASS |
| VII. Clear errors | RFC 7807 with stable codes for every spec'd error (contracts/openapi.yaml); UI maps codes to plain-language messages | PASS |
| Tech constraints | Stack, package/artifact names, Bean Validation, springdoc, CORS, size limit, rate limit all as mandated | PASS |

**Post-design re-check (after Phase 1)**: PASS — data model omits personal identifiers; contracts
expose no persistence; AI outputs carry no scores. One deviation noted, not a violation: the
brief allows "Spring AI or WebClient"; WebClient chosen (R3). Frontend test runner is Jest as
named in the brief (Vitest noted as an equivalent alternative, R11).

## Project Structure

### Documentation (this feature)

```text
specs/001-cv-match-intro/
├── plan.md              # This file
├── research.md          # Phase 0 decisions (R1–R14)
├── data-model.md        # Phase 1 entities and lifecycle
├── quickstart.md        # Phase 1 run + validation guide (V1–V13)
├── contracts/
│   ├── openapi.yaml     # Public REST API
│   └── ai-outputs.md    # Internal AI step output contracts
├── checklists/
│   └── requirements.md
└── tasks.md             # Phase 2 (/speckit-tasks)
```

### Source Code (repository root)

```text
cvfit-backend/                         # Maven artifactId cvfit-backend
├── pom.xml
└── src/
    ├── main/
    │   ├── java/com/cvfit/
    │   │   ├── CvfitApplication.java
    │   │   ├── config/                # CORS, multipart, WebClient, OpenAPI, rate-limit props
    │   │   ├── controller/            # AnalysisController, IntroController
    │   │   ├── dto/                   # API request/response records, AI output records
    │   │   ├── service/               # AnalysisService, IntroService
    │   │   ├── extraction/            # FileTypeDetector, PdfTextExtractor, DocxTextExtractor
    │   │   ├── scoring/               # TextNormalizer, EvidenceVerifier, KeywordMatcher, ScoringService
    │   │   ├── client/                # AiClient (interface), ClaudeAiClient, AiJsonParser, PromptLoader
    │   │   ├── ratelimit/             # RateLimitFilter (Bucket4j)
    │   │   └── error/                 # ErrorCode, CvfitException, GlobalExceptionHandler
    │   └── resources/
    │       ├── application.yml
    │       └── prompts/               # extract-v1.md, match-v1.md, intro-v1.md
    └── test/
        ├── java/com/cvfit/
        │   ├── unit/                  # extraction, scoring, parsing/retry, prompt loading
        │   ├── integration/           # MockMvc per endpoint + error codes, log-canary test
        │   └── support/               # FakeAiClient, fixture builders
        └── resources/fixtures/        # CV files, JDs, AI JSON responses

cvfit-web/                             # Angular project cvfit-web
├── angular.json
├── package.json
└── src/app/
    ├── core/                          # api.service, analysis.store (signals), error-messages
    ├── features/
    │   ├── input-form/                # upload, JD textarea, consent, validation
    │   ├── results/                   # score summary, breakdown, matched, gaps, suggestions, keywords
    │   ├── intro-panel/               # options, regenerate, copy, RTL
    │   └── privacy/                   # static privacy page
    ├── shared/                        # loading/progress, error banner
    └── app.routes.ts
```

**Structure Decision**: Two sibling projects at the repository root, named as mandated
(`cvfit-backend`, `cvfit-web`). The backend keeps the mandated controller/service/client/dto
layers and adds small focused packages (`extraction`, `scoring`, `ratelimit`, `error`, `config`)
so pure logic is unit-testable without Spring.

## Implementation Phases (backend first, review after each)

| Phase | Scope | Review checkpoint |
|---|---|---|
| 0 | Scaffold both projects, CI (`mvn verify`, `npm test`), config via env vars | Builds green |
| 1 | File detection/extraction, input validation, consent, full error model | V6–V7 pass with fixtures; log-canary test green |
| 2 | `AiClient`, `ClaudeAiClient`, prompt loader, extract step, JSON parse + retry | Retry/invalid-JSON tests; manual run on 3 real CVs |
| 3 | Match step, `EvidenceVerifier`, `KeywordMatcher`, `ScoringService`, `/analyses` | V1–V3, V8, V10 pass; score stable across repeat runs |
| 4 | Intro generation + `/intros` (EN/AR, all options) | V4–V5 via API; no fabricated facts in samples |
| 5 | Rate limiting, CORS, OpenAPI, timeouts, privacy/log audit | V9, V11; OpenAPI matches `contracts/openapi.yaml` |
| 6 | Web: input form, API service, error messages, privacy page | V6–V7 in UI |
| 7 | Web: results dashboard, intro panel (regenerate, copy, RTL), responsive | V4, V5, V12, V13 |
| 8 | End-to-end QA against quickstart V1–V13 and success criteria | Sign-off |

## Complexity Tracking

No constitution violations to justify.
