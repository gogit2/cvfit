# Tasks: Job Search

**Input**: Design documents from `/specs/005-job-search/`

**Tests**: Required (constitution Principle V). Paths: `BE` = `cvfit-backend/src/main/java/com/cvfit`,
`BT` = `cvfit-backend/src/test/java/com/cvfit`, `WEB` = `cvfit-web/src/app`, `EXT` = `cvfit-extension`.

## Phase 1: Setup

- [X] T001 Fix the Claude request (no `temperature`, effort, stop reasons) with tests in `BE/client/ClaudeAiClient.java`
- [x] T002 Create the extension project (manifest, TypeScript, esbuild, Jest, web-ext) in `EXT/`

## Phase 2: Foundational (backend)

- [x] T003 Add optional per-prompt model to `BE/client/AiPrompt.java` and use it in `BE/client/ClaudeAiClient.java`, with a test
- [x] T004 [P] Add `JobSearchProperties` (model, boards, auto boards, timeout), job rate limits in `BE/config/`, and settings in `application.yml` and `.env.example`
- [x] T005 [P] Add job search error codes in `BE/error/ErrorCode.java` and body-error mapping in `BE/error/GlobalExceptionHandler.java`
- [x] T006 [P] Add request and result types with the limits from data-model.md in `BE/dto/jobs/`
- [x] T007 [P] Write prompts `job-plan-v1.md` and `job-step-v1.md` in `cvfit-backend/src/main/resources/prompts/` and register them
- [x] T008 Add separate plan and step buckets in `BE/ratelimit/RateLimitFilter.java`, with a test

## Phase 3: User Story 1 - Find fitting jobs on one board (P1) 🎯 MVP

**Goal**: one Wuzzuf session from CV to list. **Independent test**: J1 to J7.

- [x] T009 [P] [US1] Unit tests for quotes, labels, unknown ids and forbidden steps in `BT/unit/JobStepRulesTest.java`
- [x] T010 [P] [US1] API tests for both endpoints, consent, limits, hostile text and log privacy in `BT/integration/JobSearchControllerIT.java`
- [x] T011 [US1] Implement `JobBoardCatalog`, `SearchPlanService`, `JobStepService`, `JudgementVerifier`, `StepValidator` and `JobSearchController` in `BE/jobs/`
- [x] T012 [P] [US1] Reader types, state detection and the Wuzzuf reader with sample-page tests in `EXT/src/boards/`
- [x] T013 [US1] Windows, deadlines, heartbeat, host lock, pace and fixed steps with tests in `EXT/src/background/`
- [x] T014 [US1] Page bridge with message checks and tests in `EXT/src/bridge/`
- [x] T015 [P] [US1] Models, API service and extension bridge with tests in `WEB/core/jobs/`
- [x] T016 [US1] Session runner and store with tests in `WEB/core/jobs/`
- [x] T017 [US1] `/jobs` wizard (CV, search words, boards, live, results) with tests in `WEB/features/jobs/`, route and hero link

**Checkpoint**: Wuzzuf trial (J8), go/no-go

## Phase 4: User Story 2 - Several boards at once (P2)

**Goal**: parallel sessions, one list. **Independent test**: J9, J10.

- [x] T018 [P] [US2] Merge, sort and filter with tests in `WEB/core/jobs/job-merge.ts`
- [x] T019 [P] [US2] Indeed and NaukriGulf readers with sample-page tests in `EXT/src/boards/`
- [x] T020 [US2] Parallel sessions that fail separately, with tests, in `WEB/core/jobs/jobs.store.ts`

## Phase 5: User Story 3 - Incognito or my account (P2)

**Goal**: safe choice per board. **Independent test**: J12, J13.

- [x] T021 [US3] Mode choice, account warning and consent, pause and continue, with tests, in `WEB/features/jobs/` and `EXT/src/background/`

## Phase 6: User Story 4 - Posts (P3)

**Goal**: hiring posts. **Independent test**: J14.

- [x] T022 [US4] LinkedIn and Facebook readers (ads and posts) with sample-page tests, and assisted mode, in `EXT/src/boards/` and `WEB/core/jobs/`

## Phase 7: User Story 5 - Use a found job (P3)

**Goal**: handoff. **Independent test**: J11.

- [x] T023 [US5] Send a job to Match and Power through `WEB/core/job-handoff.service.ts`, with tests

## Phase 8: Polish

- [x] T024 [P] Merge the contract into `specs/001-cv-match-intro/contracts/openapi.yaml` and check `ApiContractIT`
- [x] T025 [P] Update `README.md`, add `EXT/README.md`, update the privacy page, and add the extension to `.github/workflows/ci.yml`
- [x] T026 [P] Chrome and Edge build in `EXT/`
- [x] T027 Run J1 to J15 and record results in `specs/005-job-search/checklists/validation-run.md`

## Dependencies

- Phase 2 blocks everything. US1 blocks US2 to US5, which are independent of each other after it.
- Parallel in US1: T009, T010, T012 and T015 touch different projects.

## Strategy

MVP is US1 on Wuzzuf. The owner asked for the build to run to the end, so later phases go on without
waiting, but boards that have not passed a live trial are reported as untested.
