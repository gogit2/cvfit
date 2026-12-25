# CVFit

**Make your CV fit the job.** Upload a CV (PDF or Word .docx) and paste a job description; CVFit
shows an explainable match score, the requirements your CV already meets (with the exact CV line
as evidence), the gaps, truthful improvement suggestions, missing keywords, and a short recruiter
intro paragraph you can tailor, regenerate and copy.

**Power my CV** (`/power`): upload your CV's LaTeX source (`.tex`) and a job description; CVFit
rewords, reorders and surfaces what is already in your CV to match the job, shows every change
(before/after, the requirement it targets, the CV evidence behind it) so you can accept or reject
it, and gives you a tailored `.tex` to download. It keeps the LaTeX structure, never adds skills or
facts you don't have, and builds the new file in your browser.

CVFit never invents skills or experience, keeps nothing (no accounts, no history), and never logs
CV or job description content. See the [constitution](.specify/memory/constitution.md).

## Repository layout

| Path | What |
|---|---|
| `cvfit-backend/` | Spring Boot 3.5 / Java 21 API (`com.cvfit`) |
| `cvfit-web/` | Angular 22 + Angular Material web app |
| `specs/001-cv-match-intro/` | Spec, plan, contracts (the merged API contract), tasks for v1 |
| `specs/004-power-my-cv/` | Spec, plan, contracts, tasks for Power my CV |
| `cvfit-extension/` | Browser extension for job search (Firefox first, then Chrome and Edge) |
| `specs/005-job-search/` | Spec, plan, contracts, tasks for job search |

## Prerequisites

- JDK 21 and Maven 3.9+ (3.8.x also works)
- Node.js 22.22+ (or 24.15+) and npm
- A Claude API key, only to run the real app or the live AI benchmark — automated tests never
  call the AI

## Configuration (environment variables)

Copy `cvfit-backend/.env.example` to `cvfit-backend/.env` (git-ignored) and fill in your key; the
backend loads it on startup. Variables set in your shell take precedence.

| Variable | Purpose | Default |
|---|---|---|
| `CVFIT_AI_PROVIDER` | `claude` (hosted) or `ollama` (local, free; CVs stay on this machine) | `claude` |
| `CVFIT_OLLAMA_MODEL` | Local model when provider is `ollama` | `qwen2.5:7b-instruct` |
| `CVFIT_OLLAMA_BASE_URL` | Ollama server | `http://localhost:11434` |
| `ANTHROPIC_API_KEY` | AI provider key — never commit or log it | (none; analyses return 503 without it) |
| `CVFIT_AI_MODEL` | Claude model ID | `claude-sonnet-5-5` |
| `CVFIT_AI_EFFORT` | How much Claude thinks (`low`, `medium`, `high`; higher is slower). Empty for older models without it | `low` |
| `CVFIT_ALLOWED_ORIGINS` | CORS origins (comma-separated) | `http://localhost:4200` |
| `CVFIT_TRUSTED_PROXIES` | Proxy IPs whose `X-Forwarded-For` is trusted | (none) |
| `CVFIT_RATE_ANALYSES_PER_HOUR` | Analyses per client IP per hour | `10` |
| `CVFIT_RATE_INTROS_PER_HOUR` | Intro regenerations per client IP per hour | `30` |
| `CVFIT_RATE_MANUAL_PER_HOUR` | Manual-mode requests per client IP per hour (shared by the analysis and Power my CV manual endpoints) | `30` |
| `CVFIT_RATE_POWER_PER_HOUR` | Power my CV runs (`/power-cvs`) per client IP per hour | `10` |
| `CVFIT_JOBS_AI_MODEL` | Claude model for job search | `claude-haiku-5-5` |
| `CVFIT_JOBS_AI_TIMEOUT_SECONDS` | AI timeout for each job search call | `30` |
| `CVFIT_JOBS_BOARDS` | Job boards offered | `wuzzuf,indeed,naukrigulf,linkedin,facebook` |
| `CVFIT_JOBS_AUTO_BOARDS` | Boards where CVFit searches and scrolls by itself; on the others the user does | `wuzzuf,indeed,naukrigulf` |
| `CVFIT_RATE_JOB_PLANS_PER_HOUR` | Job searches per client IP per hour | `10` |
| `CVFIT_RATE_JOB_STEPS_PER_HOUR` | Job search AI steps per client IP per hour | `300` |
| `CVFIT_POWER_AI_TIMEOUT_SECONDS` | AI timeout for the Power my CV rewrite step | `90` |
| `CVFIT_POWER_MAX_SEGMENTS` | Most CV text pieces sent for tailoring; the rest stay unchanged | `150` |
| `CVFIT_OPTIONS_ENABLED` / `CVFIT_OPTIONS_DEFAULT` | Offered analysis options / preselected one | `claude,manual,open-in-claude` / first enabled |
| `GEMINI_API_KEY`, `CVFIT_GEMINI_MODEL`, `CVFIT_GEMINI_TRAINING_USE` | Gemini option | none, `gemini-3.6-flash` (unverified), `true` |

## Analysis options

Users pick how their CV is analyzed, among the options the server enables
(`CVFIT_OPTIONS_ENABLED`, default `claude,manual,open-in-claude`; `CVFIT_OPTIONS_DEFAULT`):

| Option | Who processes the CV | Needs |
|---|---|---|
| `claude` | Anthropic (Claude) | `ANTHROPIC_API_KEY` |
| `local` | A model on the CVFit server (Ollama) | Ollama running with `CVFIT_OLLAMA_MODEL` installed |
| `gemini` | Google (Gemini) | `GEMINI_API_KEY`, `CVFIT_GEMINI_MODEL`. Free tier: Google may use the content to improve its products, so `CVFIT_GEMINI_TRAINING_USE=true` (default) makes users tick an extra consent; set `false` only on a paid/billed project |
| `manual` | The user's own AI: CVFit builds a prompt, the user pastes the AI's answer back | Nothing |
| `open-in-claude` | Same as manual, with buttons to open Claude (desktop app prefilled for short prompts) | Nothing |

Options whose provider isn't configured are disabled at startup; unreachable ones are greyed out in
the form (checked on load, cached 30 s). Contact details (emails, phone numbers, links) are always
removed from the CV text before it reaches any AI or prompt. Pasted answers are validated, evidence
is checked against the CV and scores are computed by CVFit.

## Power my CV (LaTeX)

Open `/power` (or click **Power my CV** on the match results — the job description is filled in).
Steps: upload `.tex` → job description → option + consent → (manual options: run the prompt in your
own AI and paste the answer) → review changes → download `<name>-powered.tex`.

- Only CV text segments are used; the header (name, contact details), comments and LaTeX markup are
  never sent to an AI or put in a prompt.
- Every change is checked: no new numbers, tools or terms that aren't in your CV, no edits to titles,
  employers, dates or contact details, no unsafe LaTeX. Changes that fail are dropped and counted.
- Rejecting all changes gives back your original file byte for byte.
- All options work: the server options (Claude, local, Gemini) and "Use your own AI" / "Open in
  Claude". Details: [specs/004-power-my-cv/quickstart.md](specs/004-power-my-cv/quickstart.md).

## Find jobs

Open `/jobs`: upload your CV, edit the suggested searches, choose boards, a time limit and a private
window or your own account. Each board opens in its own window, and CVFit lists the jobs that fit.

- Needs the CVFit extension (see `cvfit-extension/README.md`) and `claude` or `gemini` in
  `CVFIT_OPTIONS_ENABLED`. The local model is too slow for this.
- It only searches, scrolls and opens jobs. It never applies, messages or posts, and it pauses at a
  login or captcha.
- LinkedIn and Facebook run in assisted mode: you search and scroll, CVFit collects and checks.
- **Before you offer this to other people, check each board's terms.** Some boards restrict automatic
  browsing; see `specs/005-job-search/research.md`.

## Free local AI (Ollama)

For development without API credits, run a local model with [Ollama](https://ollama.com). It's
slower than the hosted model (often 30–90 s or more per analysis on a laptop) and somewhat less accurate.

```bash
ollama serve &                      # if not already running
ollama pull qwen2.5:7b-instruct     # ~4.7 GB, one time
# in cvfit-backend/.env:  CVFIT_OPTIONS_ENABLED=local,manual,open-in-claude
```

## Run and test

```bash
# Backend: http://localhost:8080 (Swagger UI at /swagger-ui.html; disabled with --spring.profiles.active=prod)
cd cvfit-backend
mvn verify                 # unit + integration tests, AI mocked
mvn spring-boot:run

# Web app: http://localhost:4200 (proxies /api to :8080)
cd cvfit-web
npm ci
npm test                   # Jest
npm start
```

Live AI smoke/benchmark (costs real API calls; checks SC-001, SC-002, SC-008):

```bash
cd cvfit-backend
ANTHROPIC_API_KEY=... mvn test -Dgroups=live-ai -Dtest.excludedGroups=none -Dtest=LiveAiBenchmarkTest
```

The full manual validation guide (scenarios V1–V13) is in
[specs/001-cv-match-intro/quickstart.md](specs/001-cv-match-intro/quickstart.md).
