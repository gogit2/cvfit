# Quickstart & Validation: Power My CV

## Prerequisites

- Backend and web app as in the root README (JDK 21, Maven, Node 22.22+).
- For server options: `ANTHROPIC_API_KEY` (or Ollama / Gemini as in 002). Manual options need nothing.
- Optional, for compile checks: a local TeX distribution with `latexmk` (TeX Live / MiKTeX).
- Sample files: `cvfit-backend/src/test/resources/tex/` (moderncv-style, awesome-cv-style, plain
  article, Arabic, fragment, broken).

## Run

```bash
cd cvfit-backend && mvn verify && mvn spring-boot:run     # :8080
cd cvfit-web && npm test && npm start                      # :4200 → open /power
```

Optional knobs: `CVFIT_RATE_POWER_PER_HOUR` (10), `CVFIT_POWER_AI_TIMEOUT_SECONDS` (90),
`CVFIT_POWER_MAX_SEGMENTS` (150).

## Validation scenarios

| # | Scenario | Steps | Expected |
|---|---|---|---|
| Q1 | Round trip | `mvn test -Dtest=TexSegmenterTest` | Every fixture: rebuilt with no changes == original, byte for byte |
| Q2 | Not LaTeX | Upload a renamed PDF / DOCX / random text as `.tex` | `NOT_LATEX` (415); UI: "Fix this" → upload step |
| Q3 | Broken / empty | Upload `broken-braces.tex`; then a `.tex` with only a preamble | `LATEX_UNSAFE_TO_EDIT`; `LATEX_NO_CV_CONTENT` |
| Q4 | No invented facts | Unit tests with crafted AI output adding "Kubernetes", "2017", "10 engineers" not in CV | Those edits dropped; `droppedChanges` counts them |
| Q5 | Locked facts | AI edit targeting a title/employer/date/contact segment | Dropped; output identical in that place |
| Q6 | Surfacing allowed | CV mentions "Docker" only in a project bullet; job asks for Docker | Skills segment may gain "Docker" with evidence from the project bullet |
| Q7 | Server option end to end | Web: `/power` → upload `moderncv-sample.tex` → paste JD → Claude → Run | Review shows summary, change cards (before/after, requirement, evidence), gaps; Download gives `moderncv-sample-powered.tex` |
| Q8 | Manual option | Choose "Use your own AI" → copy prompt → paste a valid answer (fixture `power-answer-valid.json`), then an invalid one, then one with fabricated evidence | Valid → same review; invalid → `MANUAL_ANSWER_INVALID`; fabricated edits dropped |
| Q9 | Accept / reject | Reject 2 changes, download; then "Reject all", download | First file lacks the 2 changes; second file is identical to the original (`cmp`) |
| Q10 | From match results | Run a normal analysis → click "Power my CV" on results | `/power` opens with JD filled; asks for `.tex`, option and consent again |
| Q11 | Arabic / RTL | Upload `arabic-sample.tex` with an Arabic JD | Changes in Arabic, shown right-to-left; RTL commands kept |
| Q12 | Privacy | Run Q7/Q8 with `logging.level.com.cvfit=DEBUG`; grep logs for a CV phrase, email, JD phrase | No matches; only ids, counts, sizes, durations |
| Q13 | Compiles (SC-001 sample) | For each fixture that compiles: download with all changes accepted, run `latexmk -pdf <file>` | Compiles; layout unchanged except text |
| Q14 | Rate limit | 11 `/power-cvs` calls in an hour (default 10) | 11th → `RATE_LIMITED` with `Retry-After` |

## API smoke (server option)

```bash
curl -s -F texFile=@src/test/resources/tex/moderncv-sample.tex \
     --form-string "jobDescription=$(cat src/test/resources/jd/backend-java.txt)" \
     --form-string consent=true --form-string option=CLAUDE \
     http://localhost:8080/api/v1/power-cvs | jq '.summary'
```
