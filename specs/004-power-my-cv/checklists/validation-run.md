# Validation Run: Power My CV (quickstart Q1–Q14)

**Date**: 2026-12-06 · **Build**: local working tree (no commits yet) · **Backend** :8080, **web** :4200

Automated suites: backend `mvn -o verify` → 279 tests, 0 failures. Web `npm test` → 24 suites,
235 tests passed; `ng build` clean.

| # | Result | How it was checked |
|---|---|---|
| Q1 Round trip | PASS | `TexSegmenterTest`: every valid fixture rebuilt with no changes equals the original, byte for byte |
| Q2 Not LaTeX | PASS | Live: fake PDF renamed `.tex` → `NOT_LATEX`; IT for PDF on all 3 endpoints; web spec "Fix this" → upload |
| Q3 Broken / empty | PASS | Live: `broken-braces.tex` → `LATEX_UNSAFE_TO_EDIT`, `preamble-only.tex` → `LATEX_NO_CV_CONTENT` |
| Q4 No invented facts | PASS | `ChangeVerifierTest`, `PowerControllerIT` with `rewrite-fabricated.json` (6 dropped) |
| Q5 Locked facts | PASS | `FactGuardTest` / `ChangeVerifierTest` (locked title, education, header edits dropped) |
| Q6 Surfacing allowed | PASS | Fixture change C2 adds "Docker" to skills with evidence from a project bullet; kept |
| Q7 Server option live | NOT RUN | Needs a real AI call with the user's API key (costs credits). Covered with a mocked AI in `PowerControllerIT` and web specs |
| Q8 Manual option | PASS | Live: prompt has no email/phone/comment/preamble; valid answer → 4 changes; fabricated → 1 kept, 6 dropped; non-JSON → `MANUAL_ANSWER_INVALID`. Web spec covers prompt → answer → review |
| Q9 Accept / reject | PASS | Web specs: rejecting a change removes it from the file; "Reject all" → output equals the original |
| Q10 From match results | PASS | Web specs: results "Power my CV" hands over the JD and opens `/power`; JD prefilled, consent unchecked |
| Q11 Arabic / RTL | PASS (automated) | `arabic-sample.tex` round trip and safety tests; `dir="auto"` on user text (web spec). Not checked by eye in a browser |
| Q12 Privacy | PASS | `LogPrivacyIT.powerEndpointsLogNoContent` (body, header email, comment, JD canaries on all 3 endpoints); live log grep for CV phrases → 0 matches |
| Q13 Compiles | NOT RUN | No TeX distribution (`latexmk`) installed on this machine |
| Q14 Rate limit | PASS (automated) | `RateLimitIT.powerLimitedSeparately`; manual endpoints share the manual bucket. Not run live to avoid using the dev server's limit |
