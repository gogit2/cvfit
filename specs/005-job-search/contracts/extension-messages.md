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
| OPEN | sessionId, board, itemType, mode, minutes, automatic, terms (1 to 6), location, days (1 to 90; 0 or missing is 90) | Opens one window on the first search and sets the deadline |
| COLLECT | sessionId | Reads new visible items without any page action (first read, after a pause, assisted mode) |
| STEP | sessionId, step (AgentStep), in a guided session also result (`read`, `good`, `old`: counts for the last ITEMS) | Runs one allowed step (automatic mode only) |
| STOP | sessionId | Closes that window |
| HEARTBEAT | none | Every 5 s; windows close after 20 s without one |

## Extension → page
| Type | Data |
|---|---|
| PONG / ACCESS | answers to PING and CHECK_ACCESS |
| OPENED | deadline, guided (true for automatic Facebook posts). Then the extension picks the pages, every STEP except STOP is one more turn, and `atEnd` means all pages are used |
| ITEMS | up to 10 new FoundItems (30 in a guided session; a post sent without its date or its own link can come again with it), atEnd, hasNextPage, note (`NOTHING_SEEN` or `OTHER_PAGE`, only when nothing on the page could be read), from (in a guided session: the group or search just read) |
| PAUSED | reason: LOGIN, CAPTCHA, BLOCKED or LEFT_BOARD. The page continues with COLLECT |
| CLOSED | reason: TIME_UP, STOPPED, WINDOW_CLOSED or PAGE_GONE |
| ALIVE | open session ids |
| ERROR | reason: NO_PRIVATE_ACCESS, NO_SITE_ACCESS, PAGE_UNREADABLE or BAD_REQUEST |

## Rules the extension enforces by itself
- Only the five step types run. There is no general "click", "type" or "run script" message.
- Searches open the board's own search address. Nothing is typed in the page. The only thing
  pressed is "See more" inside a post's own words, in automatic mode; never a link.
  It may point at a post's date, because Facebook shows the post's address only then.
- A window that leaves the board's host pauses, and nothing is read there.
- At least 3 s pass between page actions, one at a time per window.
- Only windows it opened are touched or closed.
- Passwords, cookies, messages, notifications and profile pages are never read. The manifest does not
  ask for the cookies or history permissions.
- Site access is asked for only the boards the user picks.
