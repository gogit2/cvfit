# Implementation Plan: Job Search

**Branch**: `005-job-search` | **Date**: 2026-12-25 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/005-job-search/spec.md`

## Summary

The user uploads a CV on `/jobs`, edits the suggested search words, picks boards and presses Start.
A browser extension opens one window per board and performs a fixed set of actions. The CVFit page
runs the loop: it receives job text from the extension, sends small batches to the backend, and
passes the next allowed step back. The backend is stateless: an AI labels each item and proposes the
next step, and code checks both. Results live only in the page. A **Wuzzuf trial (phase 3) is a
go/no-go gate** before the other boards and the full UI. Details: [research.md](research.md).

## Technical Context

**Language/Version**: Java 21 (backend); TypeScript 6, Angular 22.3 (web); TypeScript WebExtension,
Manifest V3 (extension)

**Primary Dependencies**: backend and web unchanged. Extension dev-only: TypeScript, esbuild
(bundling), Jest + jsdom (tests), `web-ext` (run and lint in Firefox). No runtime libraries.

**Storage**: none on the server. Page memory for results; `storage.session` (memory only) for the
extension's window ids and deadlines, never job text.

**Testing**: JUnit 5, Mockito, MockWebServer, MockMvc; Jest for web and extension, with saved and
cleaned sample pages per board. Real boards only in manual runs.

**Target Platform**: desktop Firefox first, then Chrome and Edge

**Project Type**: web application plus browser extension

**Performance Goals**: first judged job < 45 s (SC-002); one step call p90 < 8 s on the hosted
model; session closes < 10 s after its limit or Stop (SC-006)

**Constraints**: batch ≤ 10 items, ≤ 2,000 characters per item; per board session ≤ 60 steps, ≤ 6
searches, ≤ 15 result pages, ≤ 200 items; at least 3 s between page actions; no CV or job text in
logs

**Scale/Scope**: 2 endpoints, 2 prompts, 1 web route, 1 new extension project, 5 board readers

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.* Constitution v1.3.0.

| Principle | How the plan complies | Status |
|---|---|---|
| I. Truthfulness | Search words come only from the CV; job details come from the page, not the AI | PASS |
| II. Privacy | Contact details removed before the AI; readers pick only job fields; nothing stored or logged; page memory only | PASS |
| III. Explainability | Every label has a reason and a quote checked in code; no fit list stays viewable | PASS |
| IV. Reliable AI | All providers behind `AiClient`; bounded loop with a fixed step list; strict JSON, max 2 retries; versioned prompts; keys only on the backend | PASS |
| V. Testability | Mocked AI; sample pages per reader; tests for rejected steps, hostile text, quotes and limits | PASS |
| VI. Stateless & scope | No server sessions; only what spec 005 allows | PASS |
| VII. Clear errors | Codes and board statuses for each listed problem; boards fail separately | PASS |
| VIII. Safe output | No document output | N/A |
| IX. Safe browsing | Steps enforced twice (backend and extension); host locked to the board; pauses on login, captcha or block; account consent; no disguise | PASS, with the board rules risk below |

**Post-design re-check**: PASS. No constitution violations.

**Open risk, owner decision needed**: see "Board rules" in [research.md](research.md) R8. LinkedIn
states that automated access without its express permission is prohibited, and the public crawl rules
of Facebook and Wuzzuf search pages also exclude bots. Each board therefore has its own on/off
setting and its own go/no-go.

## Project Structure

### Documentation (this feature)

```text
specs/005-job-search/
├── plan.md, research.md, data-model.md, quickstart.md
├── contracts/openapi-delta.yaml, contracts/extension-messages.md
├── checklists/requirements.md
└── tasks.md            # /speckit-tasks
```

### Source Code (changes)

```text
cvfit-backend/src/main/java/com/cvfit/
├── client/        AiPrompt (+ optional model and effort), ClaudeAiClient (no temperature,
│                  effort, stop reasons)
├── jobs/          JobSearchController, SearchPlanService, JobStepService, StepValidator,
│                  JudgementVerifier, JobBoard
├── dto/jobs/      SearchPlan, JobStepRequest, JobStepResult, FoundItem, Judgement, AgentStep, ai/*
├── config/        JobSearchProperties, CvfitProperties.Rate (+ job limits)
├── error/         ErrorCode (+ JOB_SEARCH_BOARD_DISABLED, INVALID_JOB_SEARCH_REQUEST)
└── ratelimit/     RateLimitFilter (+ job plan and job step buckets)
cvfit-backend/src/main/resources/prompts/   job-plan-v1.md, job-step-v1.md

cvfit-extension/                 # new
├── manifest.json, package.json, tsconfig.json, build script
├── src/background/              windows, deadlines, step runner, host lock
├── src/bridge/                  content script on the CVFit site only
├── src/boards/                  one reader per board + shared types
└── test/                        sample pages and Jest tests

cvfit-web/src/app/
├── core/jobs/                   models, api service, extension bridge, session runner, store
├── features/jobs/               wizard: CV → Search words → Boards → Live → Results
├── features/hero/               link to /jobs
└── app.routes.ts                + /jobs
```

**Structure Decision**: the extension is a third project because browsers load it separately. It
holds no AI logic and never calls the backend, so all rules about AI stay in the existing layers.

## Implementation Phases (review after each)

| Phase | Scope | Review |
|---|---|---|
| 0 | Fix `ClaudeAiClient`: stop sending `temperature`, handle stop reasons, add optional model and effort | Unit tests; one live Claude call with the owner's key |
| 1 | Backend: search plan and job step endpoints, prompts, checks, limits | J1–J4 with a mocked AI |
| 2 | Extension base: windows, private mode, deadlines, bridge, fixed steps; Wuzzuf reader; a minimal `/jobs` page | J5–J7 in Firefox |
| 3 | **Wuzzuf trial, go/no-go**: quality, speed, cost, blocks | J8; the owner decides |
| 4 | Full `/jobs` wizard, results, filters, merge, handoff to Match and Power | J9–J11 |
| 5 | Indeed, NaukriGulf, then LinkedIn and Facebook with posts and own account, each with its own go/no-go | J12–J14 |
| 6 | Chrome and Edge build, docs, privacy page, log audit | J15 |

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Third project (`cvfit-extension`) | A site can't open private windows or read other sites | Links only: no collecting or timer. Local program: separate install and separate logins |
