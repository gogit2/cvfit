# Internal Contract: AI Step Outputs

These are the JSON shapes the `AiClient` MUST receive from each AI step. They are internal
(not exposed by the API) but are contracts in the sense of Principle IV: any response that fails
parsing or validation is retried (max 2) and then fails with `AI_INVALID_OUTPUT`. Field rules are
in [data-model.md](../data-model.md); enum values match [openapi.yaml](openapi.yaml).

Each prompt file (`prompts/<step>-v1.md`) embeds the schema below and wraps user content in tagged
blocks that are declared to be data only.

## Step 1 — extract (`extract-v1.md`)

Input: `<cv>` raw CV text, `<job>` raw job description. Temperature 0.

```json
{
  "candidateProfile": "CandidateProfile (see openapi.yaml)",
  "jobProfile": "JobProfile (see openapi.yaml)"
}
```

Rules embedded in the prompt: extract only what is explicitly present; `evidence` and
`highlights` are verbatim CV text; do not extract name or contact details; split the job into
atomic requirements (≤ 40) with `MUST` only when stated as required/mandatory/essential;
requirement `text` in English; each keyword as `{term, variants}` where variants hold English and
Arabic equivalents (FR-017b). The intro never contains the user's name or a name placeholder.

## Step 2 — match (`match-v1.md`)

Input: `<candidateProfile>` and `<jobProfile>` JSON only (never raw text), plus intro options.
Temperature 0 for assessments; the intro is generated in the same call.

```json
{
  "assessments": [
    { "requirementId": "R1", "status": "MET|PARTIAL|GAP", "cvEvidence": "string|null", "note": "string" }
  ],
  "categoryRationales": [
    { "category": "SKILLS|EXPERIENCE|EDUCATION|KEYWORDS", "reasons": ["string"] }
  ],
  "suggestions": [
    { "type": "REORDER|REPHRASE|HIGHLIGHT|ADD_IF_TRUE", "text": "string", "relatedRequirementId": "R2|null" }
  ],
  "intro": { "text": "string" }
}
```

Validation beyond types: exactly one assessment per job requirement; `cvEvidence` required for
`MET`/`PARTIAL`; `ADD_IF_TRUE` suggestions must reference an existing requirement ID. After
evidence verification, `ADD_IF_TRUE` suggestions whose requirement ended up verified MET are
dropped. All prose (`note`, `reasons`, suggestion `text`) is English (FR-017b); `cvEvidence` stays in
the CV's original language. No scores are
accepted from the AI — scoring is done in code (research R6).

## Intro regenerate (`intro-v1.md`)

Input: `<candidateProfile>`, `<jobProfile>`, options. Temperature 0.7.

```json
{ "text": "string" }
```

Validation: non-empty, ≤ 900 chars, line count equals `options.lines` (lines split on newline;
if the model returns a single block, it is re-requested once with an explicit line reminder).
