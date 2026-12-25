# Research: Job Search

## R1. How to control the boards
- **Decision**: a Manifest V3 WebExtension. It opens windows with `windows.create`, using
  `incognito: true` for private mode, and closes only the window ids it created.
- **Rationale**: a normal site can't read or scroll other sites. The user must allow the extension in
  private windows; the extension checks this first (FR-008).
- **Alternatives**: links only (kept as the fallback); a local Playwright program (extra install,
  separate login).
- **To confirm in phase 2**: private-window access check, and site access. Firefox treats MV3 host
  permissions as optional, so the extension must check and request access per board.

## R2. How the page and extension talk
- **Decision**: a small content script on the CVFit origin relays checked messages between the page
  and the extension's background script. See contracts/extension-messages.md.
- **Rationale**: one method for Firefox, Chrome and Edge, with no fixed extension id.
- **Alternatives**: `externally_connectable` (Firefox support not confirmed).

## R3. Who runs the loop
- **Decision**: the CVFit page. The extension only performs steps and returns items. The page calls
  the backend and holds the results.
- **Rationale**: the backend keeps one allowed origin, results stay in page memory, and closing the
  page ends everything. The page sends a heartbeat every 5 s; if it stops for 20 s, the extension
  closes its windows.
- **Note**: Firefox background scripts can be unloaded when idle, so window ids and deadlines go in
  `storage.session`, and deadlines are checked on every wake-up.

## R4. AI model
- **Decision**: `claude-haiku-5-5` for the Claude option in job search
  (`CVFIT_JOBS_AI_MODEL`), effort `low`. Gemini works as today. Local is
  not offered: one answer took 3 to 4 minutes in the Dec 2 live test.
- **Rationale**: Anthropic describes Haiku 5.5 as built for high-volume classification and extraction.
  Price is $0.10 in / $0.50 out per million tokens for prompts up to 100,000 tokens.
- **Rough cost, to be measured**: a step of about 8,000 input and 1,500 output tokens costs about
  $0.0016. A full 60-step session is then about $0.09. This is an estimate, not a measurement.
- **Alternative**: Sonnet 5.6 ($2 / $10) if the trial shows poor judgement.

## R5. Claude request fixes (existing bug)
- **Finding**: `ClaudeAiClient` always sends `temperature`. Anthropic's Sonnet 5.5 page says setting
  it returns a 400 error, and the Haiku 5.5 guide says to omit it. The current default model is
  Sonnet 5.5, so the Claude option probably fails today. Not confirmed with a live call.
- **Decision**: leave `temperature` out of Claude requests. Send `output_config.effort` when set.
  Treat `refusal` and `max_tokens` stop reasons as invalid output. Leave room for thinking in
  `max_tokens`, because it counts toward the limit.
- Structured outputs are available on Haiku 5.5. Start with the current strict JSON checks, and add
  structured outputs only if the trial shows many retries.

## R6. Judging and choosing the next step
- **Decision**: one AI call per batch returns judgements and one next step. Code then:
  1. rejects unknown item ids and fills missing ones with "not checked";
  2. checks each quote against that item's text, using the existing `EvidenceVerifier`;
  3. lowers a strong fit without a verified quote to maybe;
  4. checks the step against the fixed list, the search words the user approved, and the limits. An
     invalid step becomes the default: scroll, then next page, then next search word, then stop.
- Scrolling between batches needs no AI call. The extension scrolls until it has up to 10 new items.
- The AI may only pick from the approved search words. It can't write free text into a board.

## R7. Reading pages
- **Decision**: one reader per board with fixed fields: id, title, company, place, date, text, link,
  type. Links must be https and on the board's host. No raw page HTML leaves the board page.
- Readers also detect login, captcha, block and unreadable states, then the session pauses.
- Pages may load slowly or be slowed when a window is covered. Windows open side by side at a normal
  size. The effect on scrolling is checked in phase 2.

## R8. Board rules (checked 2026-12-25)
- **LinkedIn**: robots.txt says automated access without its express permission is strictly
  prohibited, and disallows everything for general bots.
- **Facebook**: robots.txt disallows everything for general bots.
- **Wuzzuf**: robots.txt allows most pages but disallows search URLs with `?q=`. A plain script
  request to its search and policy pages got a 403. Its terms could not be read.
- **Indeed (Egypt)**: robots.txt allows general pages, with many exceptions. Terms not checked.
- **NaukriGulf**: robots.txt could not be loaded.
- **Bayt** (checked 2026-12-26): robots.txt excludes `/en/jobs/` searches and all sort and filter settings, but not the plain
  country pages (`/en/egypt/jobs/...-jobs/?page=2`), which CVFit uses. A plain script request got a bot check. Terms not
  checked. The owner chose automatic mode; the user completes any check, and after 3 repeats in a row CVFit stops.
- **Meaning**: robots.txt is written for crawlers, not for a user's own browser, but it shows what the
  boards want. This is not legal advice. Technical success does not mean permission.
- **Decision**: a server setting per board (`CVFIT_JOBS_BOARDS`), a calm pace, and no bypassing. For
  any board that refuses automation, the fallback is **assisted mode**: the user searches and
  scrolls, and CVFit collects and judges what appears. The owner reads each board's terms, or asks
  for permission, before it is turned on for the public.
- **Defaults**: `CVFIT_JOBS_AUTO_BOARDS=wuzzuf,indeed,naukrigulf,bayt,facebook`. LinkedIn is assisted, because
  its published rule is explicit. Facebook started as assisted too; the owner turned on automatic mode after
  being told that Facebook excludes bots and may limit or ban accounts.

## R9. Duplicates
- **Decision**: same board and id, or same link, is the same job. Across boards, merge only when the
  normalized title, company and place all match. Missing details never cause a merge.

## R10. Limits
- **Decision**: 10 search plans and 300 steps per hour per IP, in separate buckets.
- **Rationale**: one full five-board search can use up to 300 steps.
