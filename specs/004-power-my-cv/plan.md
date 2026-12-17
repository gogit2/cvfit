# Implementation Plan: Power My CV

**Branch**: `004-power-my-cv` | **Date**: 2026-12-06 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/004-power-my-cv/spec.md`

## Summary

The user uploads a LaTeX `.tex` CV and a job description and gets back a tailored `.tex` with
reviewable changes. The backend never lets the AI touch LaTeX structure: a hand-written
**segmenter** splits the file into fixed LaTeX (never sent, never changed) and numbered **text
segments** (bullets, paragraphs, prose arguments) plus **groups** (list items that may be
reordered). The AI only proposes edits to segment text and item order, each with requirement ids
and CV evidence. Code then checks every change (evidence exists, no new facts/numbers/terms,
LaTeX-safe) and drops the rest. The response is a **document model** (fixed pieces + segments +
groups + changes); the browser rebuilds the file from accepted changes, so any subset of changes is
safe and rejecting all gives back the original byte for byte. Server options run a two-step AI
pipeline (job requirements → rewrite); manual options reuse the 002 copy-paste flow with the
`.tex` source sent back for re-segmentation. Details: [research.md](research.md).

## Technical Context

**Language/Version**: Java 21 (backend); TypeScript, Angular 22.3 (frontend) — unchanged

**Primary Dependencies**: unchanged (Spring Boot 3.5.16, WebClient, springdoc, Bucket4j; Angular
Material/CDK). No new libraries: LaTeX segmenting, safety checks and the browser-side word diff are
small in-house code (research R1, R9).

**Storage**: N/A (stateless; file built in the browser)

**Testing**: JUnit 5, Mockito, MockWebServer, MockMvc; Jest. New `.tex` fixtures (moderncv-style,
awesome-cv-style, plain article, Arabic/polyglossia, fragment without `\begin{document}`, broken
braces). Optional local compile check with `latexmk` in quickstart (not in CI).

**Target Platform**: unchanged

**Project Type**: Web application (backend API + SPA)

**Performance Goals**: segmenting + checks < 200 ms for a 2-page CV; hosted AI result < 60 s
(SC-005); manual prompt/answer processing < 2 s server time

**Constraints**: `.tex` ≤ 5 MB upload and ≤ 50,000 chars of text content; UTF-8 only; ≤ 150
editable segments sent to the AI; AI timeout for the rewrite step 90 s (Claude/Gemini), Ollama
unchanged (300 s); no CV/JD/answer content in logs

**Scale/Scope**: 3 new endpoints; 1 new route with 5–6 steps; 3 new prompt files; 3 new error codes

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.* Constitution v1.2.0.

| Principle | How the plan complies | Status |
|---|---|---|
| I. Truthfulness | AI may only reword/reorder/shorten/surface; every change needs evidence verified against the original text; FactGuard drops changes adding numbers, years or tech/proper-noun terms not in the CV; short "fact" segments (titles, employers, dates, degrees) and contact segments are locked; entries are never deleted (groups keep every item); gaps are listed, never written | PASS |
| II. Privacy | `.tex` processed in memory; contact details redacted from every segment sent to an AI or put in a prompt; contact segments locked so they come back unchanged; file built in the browser; JD handoff from match results stays in browser memory; logs only counts/sizes/durations | PASS |
| III. Explainability | Every change shows before/after, requirement(s), evidence and reason; coverage before/after computed in code from verified statuses | PASS |
| IV. Reliable AI | All providers behind `AiClient`; two-step pipeline: (1) JD → structured requirements, (2) rewrite from structured JSON only (requirements JSON + code-built segments JSON — the AI never sees the raw file); strict JSON + max 2 retries; versioned prompts `power-extract-v1`, `power-rewrite-v1`, `power-manual-v1`; user text tagged as data; per-step timeouts. Manual answer = untrusted input through the same checks | PASS |
| V. Testability | Unit tests for detector, segmenter (round-trip on all fixtures), safety checker, FactGuard, answer parser; MockMvc for all 3 endpoints and every new error; mocked AI only; Jest for store, assembler, review UI | PASS |
| VI. Stateless & scope | No server state between manual calls (client re-sends `.tex` source); only `.tex` in, `.tex` out; no compile/PDF; no cover letters | PASS |
| VII. Clear errors | New codes `NOT_LATEX`, `LATEX_NO_CV_CONTENT`, `LATEX_UNSAFE_TO_EDIT` with plain messages and wizard "Fix this" targets; existing codes reused | PASS |
| VIII. Safe output | Structure can't change by construction (only segment text is replaced; groups only permute whole items); each new segment text passes TexSafetyChecker; files that can't be segmented safely are refused up front | PASS |

**Post-design re-check**: PASS. No violations; Complexity Tracking empty.

## Project Structure

### Documentation (this feature)

```text
specs/004-power-my-cv/
├── plan.md, research.md, data-model.md, quickstart.md
├── contracts/openapi-delta.yaml, contracts/power-answer.md
├── checklists/requirements.md
└── tasks.md            # /speckit-tasks
```

### Source Code (changes)

```text
cvfit-backend/src/main/java/com/cvfit/
├── power/
│   ├── tex/       TexDetector (content check, UTF-8), TexSegmenter (→ TexDocument),
│   │              TexDocument / Piece / Segment / Group / GroupItem, TexSafetyChecker, TexEscaper
│   ├── guard/     FactGuard (numbers, years, new terms, locked segments), ChangeVerifier
│   │              (evidence + FactGuard + safety → accepted / dropped)
│   ├── PowerService            server options: segment → redact → AI step 1 → AI step 2 → verify
│   ├── PowerManualService      manual options: prompt; pasted answer → re-segment → verify
│   ├── PowerAnswerParser       lenient JSON extraction + strict DTO validation (reuses 002 approach)
│   ├── PowerResultAssembler    coverage, summary, notes
│   └── PowerController         POST /power-cvs, /power-manual-prompts, /power-manual-results
├── dto/power/     PowerResult, DocumentModel, SegmentView, GroupView, Change, ChangeType,
│                  RequirementCoverage, PowerGap, PowerSummary, PowerManualPrompt,
│                  PowerManualResultRequest, ai/PowerExtractOutput, ai/PowerRewriteOutput
├── client/        AiPrompt (+ optional timeoutSeconds), Claude/Gemini clients honour it
├── error/         ErrorCode (+NOT_LATEX, LATEX_NO_CV_CONTENT, LATEX_UNSAFE_TO_EDIT)
├── config/        CvfitProperties.Rate (+powerPerHour), PowerProperties (timeout, max segments)
└── ratelimit/     RateLimitFilter (+power bucket; power manual endpoints → manual bucket)
cvfit-backend/src/main/resources/prompts/  power-extract-v1.md, power-rewrite-v1.md, power-manual-v1.md
cvfit-backend/src/test/resources/tex/      fixtures

cvfit-web/src/app/
├── core/
│   ├── power/     power.models.ts, power-api.service.ts, power.store.ts (signals),
│   │              tex-assembler.ts (pure: model + accepted ids → string), word-diff.ts
│   ├── job-handoff.service.ts   carries JD from match results to /power (memory only)
│   └── input-validation.ts      (+isValidTexFile), error-messages.ts (+3 codes)
├── features/power/
│   ├── power-wizard.component    route /power; steps Upload .tex → Job → Option → (Run with AI) → Review
│   ├── review-step/             summary, change cards (accept/reject, before/after diff,
│   │                            requirements, evidence), gaps, notes, Download .tex
│   └── (reuses upload-dropzone with accept=".tex", option-picker, manual-flow parts, stepper)
├── features/hero/        second CTA "Power my CV (LaTeX)"
├── features/wizard/results-step/  "Power my CV" button → handoff JD → /power
└── app.routes.ts         + /power
```

**Structure Decision**: same two projects. A new backend package `power` (with `tex` and `guard`
sub-packages) keeps the LaTeX handling isolated and unit-testable; layering (controller → service →
client) unchanged. Frontend gets its own store and route; it reuses the existing option picker,
manual-flow parts, dropzone and stepper rather than forking the analysis wizard.

## Implementation Phases (backend first, review after each)

| Phase | Scope | Review |
|---|---|---|
| 1 | TexDetector, TexSegmenter, TexSafetyChecker, TexEscaper + fixtures; round-trip tests; new error codes | Q1–Q3 via unit tests |
| 2 | FactGuard, ChangeVerifier, PowerAnswerParser, PowerResultAssembler (no AI) | Q4–Q6 via unit tests |
| 3 | Prompts + PowerService (server options) + `/power-cvs` + rate limit + timeout override | Q7 via API with mocked AI; optional live run |
| 4 | Manual: `/power-manual-prompts`, `/power-manual-results` | Q8 via API |
| 5 | Web: route, store, assembler, review step, download, hero CTA, results-step handoff | Q9–Q11 in browser |
| 6 | Contract merge into ApiContractIT, README/docs, privacy log audit, compile check on fixtures | Q12, SC-001 sample |

## Complexity Tracking

No constitution violations to justify.
