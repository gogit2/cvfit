# CVFit

**Make your CV fit the job.** CVFit does three things:

- **Match my CV** (`/`): add your CV (PDF or Word) and a job ad. You get an explained match score,
  the requirements you meet with the CV line that proves each one, the gaps, missing keywords,
  honest suggestions, and a short intro for the recruiter.
- **Power my CV** (`/power`): add your CV's LaTeX source (`.tex`) and a job ad. CVFit rewords and
  reorders what is already there, shows every change so you can accept or reject it, and gives you a
  new `.tex` file.
- **Find jobs** (`/jobs`): CVFit suggests searches from your CV, opens the job boards you choose, and
  lists the jobs with a fit label and the reason. Boards: Wuzzuf, Indeed, NaukriGulf, Bayt, LinkedIn and
  Facebook.

![Home page: add your CV and the job ad](docs/images/home.png)

![Find jobs: the job list on the left, the chosen job on the right](docs/images/jobs.png)

<details>
<summary>More pictures</summary>

![Match result](docs/images/match.png)

![Find jobs in dark mode](docs/images/jobs-dark.png)

</details>

The pictures use made-up jobs and CVs. The app works on phones and in light and dark mode, but
Find jobs needs a desktop browser with the extension.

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
| `specs/005-job-search/` | Spec, plan, contracts, tasks for job search, and `progress.md` (what is left) |
| `design/ui-options/` | UI designs that were considered; the app uses `7T6.png` (teal and sand) |

## Prerequisites

- JDK 21 and Maven 3.9+ (3.8.x also works)
- Node.js 22.22+ (or 24.15+) and npm
- Your own Claude, Gemini or Groq API key, only to use those options in the app or run the live AI benchmark;
  automated tests never call the AI

## Configuration (environment variables)

Copy `cvfit-backend/.env.example` to `cvfit-backend/.env` (git-ignored); the backend
loads it on startup. It holds no AI keys: each user enters their own Claude, Gemini or Groq key in the app.
Variables set in your shell take precedence.

| Variable | Purpose | Default |
|---|---|---|
| `CVFIT_AI_PROVIDER` | `claude` (hosted) or `ollama` (local, free; CVs stay on this machine) | `claude` |
| `CVFIT_OLLAMA_MODEL` | Local model when provider is `ollama` | `qwen2.5:7b-instruct` |
| `CVFIT_OLLAMA_BASE_URL` | Ollama server | `http://localhost:11434` |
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
| `CVFIT_CLIENT_IP_HEADER` | Header with the visitor's address, for hosts whose proxy always sets it (Render: `CF-Connecting-IP`). Leave empty elsewhere, or visitors can fake it | empty |
| `CVFIT_JOBS_BOARDS` | Job boards offered | `wuzzuf,indeed,naukrigulf,bayt,linkedin,facebook` |
| `CVFIT_JOBS_AUTO_BOARDS` | Boards where CVFit searches and scrolls by itself; on the others the user does | `wuzzuf,indeed,naukrigulf,bayt,facebook` |
| `CVFIT_RATE_JOB_PLANS_PER_HOUR` | Job searches per client IP per hour | `10` |
| `CVFIT_RATE_JOB_STEPS_PER_HOUR` | Job search AI steps per client IP per hour | `300` |
| `CVFIT_POWER_AI_TIMEOUT_SECONDS` | AI timeout for the Power my CV rewrite step | `90` |
| `CVFIT_POWER_MAX_SEGMENTS` | Most CV text pieces sent for tailoring; the rest stay unchanged | `150` |
| `CVFIT_OPTIONS_ENABLED` / `CVFIT_OPTIONS_DEFAULT` | Offered analysis options / preselected one | `claude,manual,open-in-claude` / first enabled |
| `CVFIT_GEMINI_MODEL`, `CVFIT_GEMINI_TRAINING_USE` | Gemini option | `gemini-3.6-flash`, `true` |
| `CVFIT_GROQ_MODEL`, `CVFIT_GROQ_EFFORT` | Groq option: model and how much it thinks | `openai/gpt-oss-120b`, `low` |
| `CVFIT_GROQ_TOKENS_PER_MINUTE` | Groq limit that answers are sized to fit; raise it only for a paid plan | `8000` (free plan) |

## Analysis options

Users pick how their CV is analyzed, among the options the server enables
(`CVFIT_OPTIONS_ENABLED`, default `claude,manual,open-in-claude`; `CVFIT_OPTIONS_DEFAULT`):

| Option | Who processes the CV | Needs |
|---|---|---|
| `claude` | Anthropic (Claude) | The user's own API key |
| `local` | A model on the CVFit server (Ollama) | Ollama running with `CVFIT_OLLAMA_MODEL` installed |
| `gemini` | Google (Gemini) | The user's own API key. Free tier: Google may use the content to improve its products, so `CVFIT_GEMINI_TRAINING_USE=true` (default) makes users tick an extra consent; set `false` only on a paid/billed project |
| `groq` | Groq (an open AI model) | The user's own API key. The free plan is small: a long CV, Power my CV or a long job search may go over it |
| `manual` | The user's own AI: CVFit builds a prompt, the user pastes the AI's answer back | Nothing |
| `open-in-claude` | Same as manual, with buttons to open Claude (desktop app prefilled for short prompts) | Nothing |

Claude, Gemini and Groq run on the user's own account. The user types their key next to the AI choice; the
browser sends it with each AI request (`X-AI-Key`) and the backend uses it once, without saving or
logging it. The browser forgets it on refresh unless the user ticks "Remember this key". Use HTTPS
when you host CVFit, so keys are never sent in plain text.

Unreachable options are greyed out in the form (checked on load, cached 30 s). Contact details (emails, phone numbers, links) are always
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
- All options work: the server options (Claude, local, Gemini, Groq) and "Use your own AI" / "Open in
  Claude". Details: [specs/004-power-my-cv/quickstart.md](specs/004-power-my-cv/quickstart.md).

## Find jobs

1. Choose how to search:
   - **Use my CV:** agree to how it is used, and an AI suggests search words you can edit.
   - **Type job titles:** no CV and no AI. CVFit only searches and lists the jobs, without fit labels.
2. Add a place and choose how new the jobs must be (last 24 hours to last 3 months, never older). Jobs that
   show no date are kept and marked.
3. Choose the boards, a time limit for each (1 to 30 minutes), and a private window or your own account.
4. Each board opens in its own window. Jobs appear in CVFit as they are found; you can stop any time.

Results work like an inbox: the list is on the left and the chosen job is on the right, with why it
fits and a quote from the ad. Filter by Strong fit, Maybe or No fit, open the job on its board, or
send it to Match my CV or Power my CV.

**Download Excel** saves the jobs in the list, as filtered, with columns to follow your applications:
Status, Applied on and Notes. The file is made in your browser. Results are cleared when you refresh or
close the page, so download them first if you want to keep them.

- Needs the CVFit extension (see `cvfit-extension/README.md`). Searching with a CV also needs `claude`,
  `gemini` or `groq` in `CVFIT_OPTIONS_ENABLED`. The local model is too slow for this.
- It only searches, scrolls and opens jobs. It never applies, messages or posts, and it pauses at a
  login or captcha.
- LinkedIn runs in assisted mode: you search and scroll, CVFit collects and checks. Facebook runs by itself,
  although Facebook doesn't allow bots: it may limit or ban an account used this way. To scroll yourself,
  remove `facebook` from `CVFIT_JOBS_AUTO_BOARDS`. In one tab it goes through searches, your job groups,
  public job groups for the place you chose and your home page. It looks at each page briefly and stays only where posts fit. Only posts about
  jobs are taken.
- Posts about jobs in another country are left out; posts that don't say where the job is come later, with a note.
- Post searches ask for each job title in four ways and open "See more". With typed titles, posts that don't
  offer one of them are left out, by simple rules in your browser.
- Job search is new: it has been tested with fake job boards, not yet with the real ones.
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

## Put it online (Render)

The `Dockerfile` packs the web app and the backend into one container, and `render.yaml` holds the settings.

1. Push `main` to GitHub.
2. In Render, choose **New > Blueprint**, pick this repo and apply it.
3. Check the address Render gives you. If `cvfit-app` was taken, Render adds letters to the name.
4. Build the extension for that address:
   `cd cvfit-extension && CVFIT_ORIGINS=https://cvfit-app.onrender.com npm run build`

`main` is deployed again after each push that passes CI. The free plan sleeps after 15 minutes without visitors
and takes a minute or more to wake. Online, the user searches and scrolls on Facebook and LinkedIn.

Try the container on your computer (http://localhost:8081):

```bash
docker build -t cvfit .
docker run --rm -m 512m -p 8081:8080 -e CVFIT_ALLOWED_ORIGINS=http://localhost:8081 cvfit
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

# Browser extension, only for Find jobs
cd cvfit-extension
npm ci
npm test                   # Vitest
npm run build              # creates dist/firefox and dist/chrome
```

To load the extension in Firefox, open `about:debugging#/runtime/this-firefox`, choose **Load Temporary
Add-on** and pick `cvfit-extension/dist/firefox/manifest.json`. Then allow it in private windows and
allow the boards you want. Firefox removes it when you close the browser.

Live AI smoke/benchmark (costs real API calls; checks SC-001, SC-002, SC-008):

```bash
cd cvfit-backend
ANTHROPIC_API_KEY=... mvn test -Dgroups=live-ai -Dtest.excludedGroups=none -Dtest=LiveAiBenchmarkTest
```

The full manual validation guide (scenarios V1–V13) is in
[specs/001-cv-match-intro/quickstart.md](specs/001-cv-match-intro/quickstart.md).
