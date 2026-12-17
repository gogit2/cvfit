# Data Model: Power My CV

All objects live in memory for one request (backend) or one browser session (frontend). Nothing is
persisted. API shapes: [contracts/openapi-delta.yaml](contracts/openapi-delta.yaml).

## Backend internal (package `com.cvfit.power.tex`)

### TexDocument
| Field | Type | Notes |
|---|---|---|
| pieces | List<Piece> | Top-level order; concatenation with original segment text == source |
| segments | Map<String, Segment> | ids `S1…Sn` in document order |
| groups | Map<String, Group> | ids `G1…Gn` in document order |
| notes | List<String> | e.g. `\input` targets found, segment cap reached |

### Piece (sealed)
- `Fixed(text)` — LaTeX markup, comments, whitespace; never changed.
- `SegmentRef(segmentId)`
- `GroupRef(groupId)`

### Segment
| Field | Type | Rules |
|---|---|---|
| id | String | `S` + number, stable for the same source |
| original | String | exact source text (may contain allowlisted inline commands) |
| kind | enum `BULLET`, `PARAGRAPH`, `ARGUMENT`, `SKILLS` | from position (R2) |
| section | String? | nearest `\section`/`\cvsection` title (plain text) |
| locked | boolean | short facts, contact details, header block, beyond cap |
| lockReason | enum `SHORT_FACT`, `CONTACT`, `HEADER`, `CAP` ? | for tests/logging (no content) |

### Group / GroupItem
| Field | Type | Rules |
|---|---|---|
| Group.id | String | `G` + number |
| Group.items | List<GroupItem> | original order |
| Group.separators | List<String> | whitespace between item slots (items − 1); stays in place on reorder |
| GroupItem.id | String | `G1.1`, `G1.2`… |
| GroupItem.pieces | List<Piece> | whole item source (`\item` … up to next item/end) |

Invariant (tested on every fixture): `assemble(doc, noChanges) == source`.

## AI outputs (package `com.cvfit.dto.power.ai`)

### PowerExtractOutput
`requirements[1..40]` {id `R\d+`, text ≤ 300, category SKILLS|EXPERIENCE|EDUCATION, priority
MUST|NICE}, `keywords[0..25]` {term, variants[0..3]} — same validation as existing `JobProfile`.

### PowerRewriteOutput
- `coverageBefore[]` {requirementId, status MET|PARTIAL|GAP, segmentIds[]}
- `edits[0..60]` {segmentId, newText ≤ 2000, type REWORD|SURFACE|SHORTEN, requirementIds[1..5],
  evidence[1..3] (≤ 300 each), reason ≤ 200}
- `reorders[0..20]` {groupId, order[] (item ids), requirementIds[1..5], reason ≤ 200}
- `gaps[]` {requirementId, suggestion ≤ 300}
Manual answer = `PowerRewriteOutput` + `requirements[]` (+ optional `keywords[]`).

## API result (package `com.cvfit.dto.power`)

### PowerResult
| Field | Type | Notes |
|---|---|---|
| option | String | option used |
| document | DocumentModel | pieces/segments/groups for rebuilding |
| requirements | RequirementCoverage[] | id, text, category, priority, before, after |
| changes | Change[] | only verified, safe changes |
| gaps | PowerGap[] | requirementId, requirementText, suggestion |
| summary | PowerSummary | totalRequirements, addressedBefore, addressedAfter, changes, droppedChanges |
| notes | String[] | plain-language notes, no user content |

### Change
| Field | Type | Notes |
|---|---|---|
| id | String | `C1…` |
| type | REWORD, SURFACE, SHORTEN, REORDER | |
| segmentId / groupId | String? | exactly one set |
| before / after | String? | segment text (edits) |
| order | String[]? | new item order (REORDER) |
| requirementIds | String[] | |
| evidence | String[] | verified CV quotes |
| reason | String | |

State in the browser: `accepted: boolean` (default `true`) per change.

### Coverage rule (shared server/client, research R6)
| before | kept change targets it | after |
|---|---|---|
| GAP | no | GAP |
| GAP | yes | PARTIAL |
| PARTIAL | no | PARTIAL |
| PARTIAL | yes | MET |
| MET | any | MET |
"Addressed" = MET or PARTIAL. Client recomputes `after` from accepted changes.

## Manual flow DTOs
- `PowerManualPrompt` {prompt, texSource, desktopUrl, webUrl, promptChars}
- `PowerManualResultRequest` {option, texSource (≤ 200,000 chars), answer (≤ 100,000 chars)}

## Frontend state (`PowerStore`)
| Signal | Type |
|---|---|
| texFile | File \| null (validated: `.tex`, ≤ 5 MB) |
| jobDescription | string (may be prefilled by `JobHandoffService`) |
| selectedOption, consent, trainingConsent | as `AnalysisStore` |
| manualPrompt, manualAnswer | manual flow |
| status | idle \| loading \| ready \| error; error: ApiError |
| result | PowerResult \| null |
| accepted | ReadonlyMap<changeId, boolean> |
| derived: coverageAfter, keptCount, texOutput (via `tex-assembler`) | computed |

Validation: same JD rules as 001 (100–15,000 chars); consent re-required for every run.
