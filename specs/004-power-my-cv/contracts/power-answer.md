# Contract: AI answer for Power my CV

Used as the output of `power-rewrite-v1` (server options; without `requirements`, which come from
step 1) and as the pasted answer in manual options (with `requirements`). Unknown fields are
rejected for server output; the manual parser extracts the first JSON object from the pasted text
(code fences and chatter around it are ignored) and then validates strictly.

```json
{
  "requirements": [
    { "id": "R1", "text": "5+ years of Java backend development", "category": "EXPERIENCE", "priority": "MUST" }
  ],
  "coverageBefore": [
    { "requirementId": "R1", "status": "PARTIAL", "segmentIds": ["S14"] }
  ],
  "edits": [
    {
      "segmentId": "S14",
      "newText": "Built and maintained Java backend services for payments, using Spring Boot",
      "type": "REWORD",
      "requirementIds": ["R1"],
      "evidence": ["Developed payment services in Java with Spring Boot"],
      "reason": "Uses the job's wording 'backend services' for work already described"
    }
  ],
  "reorders": [
    { "groupId": "G2", "order": ["G2.3", "G2.1", "G2.2"], "requirementIds": ["R1"], "reason": "Puts the Java bullet first" }
  ],
  "gaps": [
    { "requirementId": "R4", "suggestion": "If you have used Kafka, state it explicitly with the project where you used it." }
  ]
}
```

## Rules checked in code (research R3, R4)

| Rule | On failure |
|---|---|
| Valid JSON, required fields, limits (data-model) | Server: retry ≤ 2 then `AI_INVALID_OUTPUT`; manual: `MANUAL_ANSWER_INVALID` |
| Unknown requirement id in edits/reorders/gaps/coverage | entry dropped |
| `segmentId` missing or locked | edit dropped |
| `order` not a permutation of the group's items | reorder dropped |
| Evidence not found in original (redacted) CV text | edit dropped |
| New number or new tool/name term not elsewhere in CV | edit dropped |
| Skills segment loses an original item | edit dropped |
| New text empty or > 1.5 × original + 40 chars | edit dropped |
| LaTeX safety (after escaping bare specials) fails | edit dropped |
| Two edits for the same segment | first kept, rest dropped |
| MET/PARTIAL coverage without a cited segment | downgraded to GAP |
| Requirement neither covered nor in `gaps` | added to gaps with a generic truthful suggestion |

Dropped entries are counted in `summary.droppedChanges`; they are never returned or logged with
content.

`newText` is plain text; it MAY use `\textbf{}`, `\textit{}`, `\emph{}` or commands already in the
original segment. Bare `& % $ # _ ^ ~` are escaped by the server.
