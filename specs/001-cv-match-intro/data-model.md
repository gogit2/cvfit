# Data Model: CV Matching & Recruiter Intro

**Feature**: `001-cv-match-intro` | **Date**: 2026-12-01

Nothing is persisted (Principle VI). All entities live in memory for one request; the web client
holds `CandidateProfile`, `JobProfile` and the latest `AnalysisResult` in signals until the page is
closed. Field names below are the JSON names used in `contracts/`.

## Request-scoped inputs

### CvDocument (internal, never serialized)

| Field | Type | Rules |
|---|---|---|
| bytes | byte[] | ≤ 5 MB (FR-001) |
| detectedType | enum `PDF`, `DOCX` | From magic bytes, not extension (FR-003) |
| text | string | Extracted; ≥ 200 non-whitespace chars else `EMPTY_CV_TEXT`; truncated at 50,000 chars |

### JobDescription (internal)

| Field | Type | Rules |
|---|---|---|
| text | string | Trimmed length 100–15,000 (FR-002); blank → `JOB_DESCRIPTION_EMPTY` |

### IntroOptions

| Field | Type | Default | Rules |
|---|---|---|---|
| tone | enum `FORMAL`, `FRIENDLY`, `CONFIDENT` | `FORMAL` | FR-014 |
| lines | int `2` or `4` | `4` | FR-014 |
| language | enum `EN`, `AR` | `EN` | FR-014; `AR` rendered RTL (FR-017) |
| format | enum `EMAIL_OPENER`, `LINKEDIN_MESSAGE`, `COVER_NOTE` | `EMAIL_OPENER` | FR-014 |

## AI step 1 output (extraction)

### CandidateProfile

| Field | Type | Rules |
|---|---|---|
| headline | string \| null | ≤ 200 chars; from CV only |
| totalYearsExperience | number \| null | 0–60; null if not derivable from CV dates |
| skills | SkillItem[] | ≤ 80 |
| experience | ExperienceItem[] | ≤ 30 |
| education | EducationItem[] | ≤ 10 |
| certifications | string[] | ≤ 30 |
| languages | string[] | ≤ 15 |

- **SkillItem**: `name` (≤ 100), `evidence` (verbatim CV text, ≤ 300).
- **ExperienceItem**: `title`, `organization`, `start`, `end` (free text as in CV, nullable),
  `highlights` (string[] ≤ 10, each verbatim/near-verbatim CV text ≤ 300).
- **EducationItem**: `degree`, `field`, `institution`, `year` (all nullable strings).

Personal identifiers (name, email, phone, address) are deliberately NOT extracted (data
minimization, Principle II).

### JobProfile

| Field | Type | Rules |
|---|---|---|
| title | string \| null | ≤ 200 |
| seniority | enum `JUNIOR`, `MID`, `SENIOR`, `LEAD`, `UNKNOWN` | |
| requirements | JobRequirement[] | 1–40 |
| keywords | Keyword[] | 0–25 |

- **JobRequirement**: `id` (`R1`…`R40`, unique), `text` (≤ 300), `category`
  (`SKILLS`, `EXPERIENCE`, `EDUCATION`), `priority` (`MUST`, `NICE`). `text` is always English
  (FR-017b).
- **Keyword**: `term` (≤ 60, as written in the job description), `variants` (string[] ≤ 3, each
  ≤ 60; equivalent terms in English/Arabic so matching works across languages, FR-017b).

## AI step 2 output (matching, raw — before verification)

- **RequirementAssessment**: `requirementId` (must exist in JobProfile), `status` (`MET`,
  `PARTIAL`, `GAP`), `cvEvidence` (string, required when MET/PARTIAL, ≤ 300), `note` (≤ 200).
- **CategoryRationale**: `category` (`SKILLS`, `EXPERIENCE`, `EDUCATION`, `KEYWORDS`),
  `reasons` (string[] 1–2, each ≤ 200).
- **Suggestion**: `type` (`REORDER`, `REPHRASE`, `HIGHLIGHT`, `ADD_IF_TRUE`), `text` (≤ 300),
  `relatedRequirementId` (nullable).
- **IntroParagraph**: `text` (≤ 900), `options` (IntroOptions).

Validation: every requirement in JobProfile has exactly one assessment; unknown IDs → invalid
output (retry).

## Response entities (after verification and scoring)

### AnalysisResult

| Field | Type | Notes |
|---|---|---|
| overallScore | int 0–100 | Computed in code (research R6) |
| capApplied | boolean | true when a must-have gap capped the score at 75 (FR-007a) |
| capReason | string \| null | e.g., "Missing must-have: 5+ years Java" |
| breakdown | CategoryScore[4] | skills, experience, education, keywords |
| matched | MatchedRequirement[] | Only verified MET/PARTIAL (FR-008, FR-009) |
| gaps | Gap[] | GAP + unverified (FR-010) |
| suggestions | Suggestion[] | ≤ 10 (FR-011) |
| missingKeywords | string[] | `term`s of keywords whose term and variants are all absent from the CV, computed in code (FR-012, FR-017b) |
| intro | IntroParagraph | Default options (US2) |
| candidateProfile | CandidateProfile | Returned for stateless regeneration (FR-015) |
| jobProfile | JobProfile | Same |

- **CategoryScore**: `category`, `score` (int 0–100 \| null when not assessed), `weight`
  (0.4/0.3/0.1/0.2), `assessed` (boolean), `reasons` (string[] 1–3, required when assessed).
- **MatchedRequirement**: `requirementId`, `requirement`, `priority`, `status` (`MET`/`PARTIAL`),
  `cvEvidence` (verified verbatim quote, original language).
- **Gap**: `requirementId`, `requirement`, `priority`, `note`.

## State / lifecycle

```text
Upload+JD+consent ─validate─► Extracting ─AI step 1─► Matching ─AI step 2─► Verifying/Scoring ─► Result
       │                         │                      │                         │
       └─ 4xx error              └─ AI_* error          └─ AI_* error              └─ (never partial)
Result ─(change options)─► Regenerating intro ─AI intro─► Result (only `intro` replaced)
```

All request data is released when the response is written. The web client discards everything
on page refresh/close (US3 scenario 4).
