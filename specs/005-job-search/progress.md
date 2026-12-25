# Progress: Job Search and New UI

**Saved**: 2026-12-25. Read this first when coming back.

## Done
- Job search from start to finish: backend, `/jobs` page and browser extension (all tasks in `tasks.md`).
- Tests: 311 backend, 260 web, 35 extension, all passing. Full flow checked in Firefox with fake
  boards and a fake AI. Details: `checklists/validation-run.md`.
- Fixed the Claude client: current models refuse `temperature`, so it is no longer sent.
- Gemini works with real calls.
- New UI applied to the whole app, on branch `006-teal-sand-ui`. 260 web tests pass; every page checked
  in Firefox (light, dark, phone size) for contrast and overflow.

## Not done yet
- [ ] First run on a real job board (start with Wuzzuf, 1 board, 3 minutes). Page reading may need fixes.
- [ ] Make Gemini faster: about 19 s per call, with a 30 s limit.
- [ ] Real Claude run: the API account had no credit.
- [ ] Run the extension in Chrome and Edge.
- [ ] Check each board's terms before public use. Wuzzuf's robots.txt disallows its search pages.

## The new UI (applied)
Chosen: option 7 "Inbox" (job list on the left, details on the right) with colour set 6, teal and sand.
Pictures and source: `design/ui-options/` (`7T6.png`, `mockups.html?d=7&c=T6`).

| Use | Colour |
|---|---|
| Primary: buttons, logo | `#0b6b80`, white text |
| Selected job, CV box | `#e3eff1` |
| Second: "Strong fit" label | `#ecd0a4`, dark text |
| "Why it fits you" box | `#faf2e4` |
| Page background | `#f8f6f2` |
| Text | `#1b1d22`, font Figtree |

- Colours live in `cvfit-web/src/styles/_tokens.scss`, light and dark side by side.
- Keep the labels Strong fit, Maybe and No fit. No number circle: CVFit does not score jobs.

## Ideas, not started
- "Open in Claude" for job search: collect first, then judge all jobs with one or two pastes.
- One connection for Qwen, Groq and OpenRouter.

## Run it
```bash
# Backend (needs JDK 21)
cd cvfit-backend && mvn spring-boot:run
# Web app (needs Node 22)
cd cvfit-web && npm start
# Extension. Snap Firefox cannot use /tmp, so give it a profile in its own folder
cd cvfit-extension && npm run build && mkdir -p ~/snap/firefox/common/cvfit-dev
npx web-ext run --source-dir dist/firefox --firefox /snap/bin/firefox \
  --firefox-profile ~/snap/firefox/common/cvfit-dev --profile-create-if-missing \
  --keep-profile-changes --start-url http://localhost:4200/jobs
```
Then allow the extension in private windows (`about:addons`) and allow boards with "Extension setup".
Job search needs `claude` or `gemini` in `CVFIT_OPTIONS_ENABLED`.
