# Contract: CVFit page ↔ extension

Messages pass through a content script that runs only on the configured CVFit origins.
Page → extension: `{ source: "cvfit", version: 1, requestId, request: { type, ... } }`.
Extension → page: `{ source: "cvfit-extension", version: 1, requestId, reply: { type, ... } }`, one reply
per request. Both sides check the origin, version and shape, and ignore anything else.

## Page → extension
| Type | Data | Effect |
|---|---|---|
| PING | none | Returns the extension version and whether private windows are allowed |
| OPEN_SETUP | none | Opens the extension's page where the user allows boards one by one |
| CHECK_ACCESS | boards | Returns which board sites the user has allowed |
| OPEN | sessionId, board, itemType, mode, minutes, automatic, terms (1 to 6), location, days (0 to 30; 0 or missing is any time) | Opens one window on the first search and sets the deadline |
| COLLECT | sessionId | Reads new visible items without any page action (first read, after a pause, assisted mode) |
| STEP | sessionId, step (AgentStep) | Runs one allowed step (automatic mode only) |
| STOP | sessionId | Closes that window |
| HEARTBEAT | none | Every 5 s; windows close after 20 s without one |

## Extension → page
| Type | Data |
|---|---|
| PONG / ACCESS | answers to PING and CHECK_ACCESS |
| OPENED | deadline |
| ITEMS | up to 10 new FoundItems, atEnd, hasNextPage |
| PAUSED | reason: LOGIN, CAPTCHA, BLOCKED or LEFT_BOARD. The page continues with COLLECT |
| CLOSED | reason: TIME_UP, STOPPED, WINDOW_CLOSED or PAGE_GONE |
| ALIVE | open session ids |
| ERROR | reason: NO_PRIVATE_ACCESS, NO_SITE_ACCESS, PAGE_UNREADABLE or BAD_REQUEST |

## Rules the extension enforces by itself
- Only the five step types run. There is no general "click", "type" or "run script" message.
- Searches open the board's own search address. Nothing is typed or clicked in the page.
- A window that leaves the board's host pauses, and nothing is read there.
- At least 3 s pass between page actions, one at a time per window.
- Only windows it opened are touched or closed.
- Passwords, cookies, messages, notifications and profile pages are never read. The manifest does not
  ask for the cookies or history permissions.
- Site access is asked for only the boards the user picks.
