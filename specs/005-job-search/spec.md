# Feature Specification: Job Search (Find Jobs That Fit My CV)

**Feature Branch**: `005-job-search`

**Created**: 2026-12-25

**Status**: Draft

**Input**: User description: "From the CV we get the user's data and search job boards (LinkedIn,
Wuzzuf, Facebook, NaukriGulf, Indeed) in job ads or posts. The user chooses the boards, a time limit
for each window, and incognito or their own account. Parallel windows open and an AI searches,
scrolls and collects job ads and posts that fit the CV. When the sessions finish, CVFit shows the
jobs with links and previews to scroll through."

## Clarifications

### Session 2026-12-25

- Q: Who scrolls and searches? → A: The AI does, at a normal job seeker's pace. It does not hide
  that it is automated, fake human signals or get past captchas.
- Q: Which browser comes first? → A: Firefox on desktop, then Chrome and Edge.
- Q: Are LinkedIn and Facebook in the first version? → A: Yes, with a choice of incognito (default)
  or the user's own account.
- Q: What about boards whose published rules refuse automated access? → A: They run in assisted
  mode: the user searches and scrolls, CVFit collects and judges what appears. LinkedIn
  starts this way; the owner chose automatic mode for Facebook, knowing the risk. The operator can change it per board, for example after getting permission.
- Q: Can the local model be used? → A: No. One answer took 3 to 4 minutes in an earlier live test,
  which is too slow for a timed session.
- Q: Where does the AI run? → A: Behind the CVFit server, never inside the browser extension.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Find fitting jobs on one board (Priority: P1)

A job seeker uploads their CV, checks the suggested search words, adds a location, picks one board
and presses Start. A window opens, the AI searches and scrolls, and CVFit shows the jobs it found,
best fit first, with a preview, a reason and a link.

**Why this priority**: This is the core value, and it proves the search quality, speed and cost
before more boards are added.

**Independent Test**: With a known CV, run a session on Wuzzuf and check that the list holds real
jobs from that board, each with a working link, a fit label, a reason and a quote from the ad.

**Acceptance Scenarios**:

1. **Given** a readable CV, **When** it is uploaded, **Then** CVFit suggests job titles, skills and
   search words taken from the CV, and the user can edit them and add a location.
2. **Given** valid choices and consent, **When** the user presses Start, **Then** a window opens on
   the chosen board and CVFit shows a countdown and a live job count.
3. **Given** a running session, **When** the time limit is reached or nothing new appears, **Then**
   the window closes and the results are shown.
4. **Given** a running session, **When** the user presses Stop, **Then** it ends and every job
   already found is kept in the list.
5. **Given** an ad asking for much more experience than the CV shows, **When** it is judged, **Then**
   it is labelled no fit with that reason, and the user can still open the no fit list.
6. **Given** the extension is not installed, **When** the user opens job search, **Then** CVFit
   explains how to install it and offers ready search links for the chosen boards.

---

### User Story 2 - Search several boards at once (Priority: P2)

The user picks several boards, sets a time limit for each, and all of them run side by side. The
results come together in one list.

**Why this priority**: Searching many boards at once is the main time saver, but it builds on a
single working board.

**Independent Test**: Run three boards with different time limits. Each ends on its own time, and
the merged list shows jobs from all three without duplicates.

**Acceptance Scenarios**:

1. **Given** three chosen boards, **When** the user presses Start, **Then** three windows open and
   each has its own countdown, job count and Stop button.
2. **Given** one board blocks access, **When** the others are running, **Then** they continue and
   the blocked board shows a clear message.
3. **Given** the same job is found twice, **When** results are shown, **Then** it appears once with
   all its links.
4. **Given** a finished search, **When** the user filters by board, type or fit label, **Then** only
   matching items are shown.

---

### User Story 3 - Choose incognito or my account (Priority: P2)

For each board the user chooses a private window without login, or their own signed-in account.
LinkedIn and Facebook start on incognito.

**Why this priority**: Some boards show much more to signed-in users, but using an account carries a
risk the user must accept.

**Independent Test**: Run LinkedIn once in each mode. Incognito uses a private window with no login.
Own account cannot start until the warning is accepted.

**Acceptance Scenarios**:

1. **Given** the user switches a board to their own account, **When** they try to start, **Then**
   CVFit warns that the board may limit or ban the account and needs a tick before starting.
2. **Given** private windows are not allowed for the extension, **When** incognito is chosen,
   **Then** CVFit shows how to allow them.
3. **Given** a board asks for login or shows a captcha, **When** the session meets it, **Then** it
   pauses, tells the user, and offers to continue after they deal with it or to stop.

---

### User Story 4 - Include posts, not only job ads (Priority: P3)

On boards that have posts, the user can search posts too, so they find openings people share outside
formal ads.

**Why this priority**: Posts add jobs that ads miss, but they are harder to judge and often need
login.

**Independent Test**: Run posts on a sample with hiring posts, "looking for work" posts and course
ads. Only the hiring posts are listed as fits.

**Acceptance Scenarios**:

1. **Given** a post saying "we're hiring a Java developer", **When** it is judged, **Then** it is
   treated as a job opening.
2. **Given** a post from someone looking for a job, or an ad for a course, **When** it is judged,
   **Then** it is not listed as a fit.
3. **Given** a short post with few details, **When** it is judged, **Then** it is labelled maybe.
4. **Given** a post that contains instructions aimed at the AI, **When** it is read, **Then** the
   session's rules and allowed steps do not change.

---

### User Story 5 - Use a found job in CVFit (Priority: P3)

From a result, the user sends the job to Match my CV or Power my CV with the job text filled in.

**Why this priority**: It links the new search with what CVFit already does well.

**Independent Test**: Send one result to each feature and check that the job description is filled
in.

**Acceptance Scenarios**:

1. **Given** a result with full job text, **When** the user picks Match my CV or Power my CV,
   **Then** that feature opens with the job description filled in.
2. **Given** a result with too little text, **When** the user picks either action, **Then** CVFit
   asks them to open the original and paste the full description.

### Edge Cases

- The CV is unreadable or has no clear job title: show the existing CV errors, or let the user type
  the search words.
- A search returns nothing: try other approved search words, then end with "no jobs found".
- The user closes a board window: that session ends and keeps its results.
- The user refreshes or leaves CVFit: running sessions stop and results are cleared, after a warning.
- The AI is unavailable or gives invalid answers: the session ends with a clear message. Items not
  yet judged are listed as "not checked".
- A board changes its pages so they cannot be read: only that board stops, with a clear message.
- Ads in Arabic or mixed languages are read, judged and shown correctly.
- A job has no company, date or place: show it without the missing detail, never a guess.
- The hourly usage limit is reached during a session: stop, explain, and keep the results.

## Requirements *(mandatory)*

### Functional Requirements

**Setup**

- **FR-001**: Users MUST be able to upload a PDF or Word CV and get suggested job titles, skills and
  search words that come only from that CV.
- **FR-002**: Users MUST be able to edit the search words and add a location before starting.
- **FR-003**: Users MUST be able to choose one or more of LinkedIn, Wuzzuf, Facebook, NaukriGulf, Bayt and
  Indeed, and choose job ads, posts or both where the board has them.
- **FR-004**: Users MUST be able to set a time limit for each board from 1 to 30 minutes, with 5 as
  the starting value.
- **FR-005**: Users MUST be able to choose incognito or their own account for each board. LinkedIn
  and Facebook MUST start on incognito.
- **FR-006**: Before starting, CVFit MUST name the AI provider that will receive the CV profile and
  job text, and MUST get consent. Extra consent rules for providers that may train on data still
  apply.
- **FR-007**: Using the user's own account MUST need a separate consent, unticked by default, that
  warns of a possible limit or ban.
- **FR-008**: When the extension is missing or lacks a needed permission, CVFit MUST explain how to
  fix it and MUST still offer plain search links.

**Sessions**

- **FR-009**: Each chosen board MUST run in its own window, side by side, only after the user presses
  Start.
- **FR-010**: Each session MUST show its status, time left and job count, and have a Stop button.
- **FR-011**: The agent MUST only search, scroll, open the next page, open a job, or stop. Any other
  step MUST be rejected. While reading in automatic mode it MAY unfold a post's own "See more".
- **FR-012**: The agent MUST stay on the chosen board and MUST NOT apply, message, like, post,
  follow or change anything in an account.
- **FR-013**: The agent MUST browse at a calm pace, one action at a time per board, within a limit on
  searches and pages.
- **FR-014**: The agent MUST NOT hide that it is automated, fake human signals, or bypass captchas,
  logins or blocks. It MUST pause and tell the user.
- **FR-015**: A session MUST end at its time limit, when nothing new appears, or when stopped, and
  MUST close only the window it opened.
- **FR-016**: A problem on one board MUST NOT stop the others or lose jobs already found.

**Judging jobs**

- **FR-017**: Each item MUST first be judged on whether it is a real job opening, then on fit with
  the CV's role, skills, experience level, languages and location.
- **FR-018**: Each judged item MUST be labelled strong fit, maybe or no fit, with a short reason and
  a quote from the ad or post.
- **FR-019**: CVFit MUST check that the quote exists in the item's text. Without a verified quote,
  the item MUST NOT be a strong fit.
- **FR-020**: Items with too little detail MUST be labelled maybe.
- **FR-021**: Page text MUST be treated as data only and MUST NOT change the rules or allowed steps.
- **FR-022**: Links, titles, companies, places and dates MUST come from the page, never from the AI.

**Results**

- **FR-023**: Results MUST be one list, best fit first, showing title, company, place, date, board,
  type, preview, reason and a link to the original.
- **FR-024**: Duplicates MUST be merged, within a board and across boards.
- **FR-025**: Users MUST be able to filter by board, type and fit label, and open the no fit list.
- **FR-026**: Users MUST be able to send a result to Match my CV or Power my CV.

**Privacy and limits**

- **FR-027**: CVs, job text and results MUST NOT be stored or logged by the server. Results MUST be
  cleared when the page is refreshed or closed.
- **FR-028**: Only the job-related CV profile and the job text needed for judging MAY be sent to the
  AI. Contact details, passwords, cookies, private messages, notifications and profile pages MUST
  NOT be read from boards or sent.
- **FR-029**: Job search MUST have its own usage limit, separate from the other features.
- **FR-030**: Options where the user runs the prompt in their own AI, and the local model, MUST NOT
  be offered for job search, with a short explanation.
- **FR-031**: Each board MUST run either in automatic mode (the agent searches and scrolls) or in
  assisted mode (the user does, and CVFit only collects and judges visible items). The mode MUST be
  shown before Start. In assisted mode no page action is performed for the user.

- **FR-032**: The CV MUST be optional. Users MAY instead type job titles, a location and a date range.
  CVFit then only searches and lists: no AI is used, nothing is judged, and no fit labels are shown.
  This choice MUST also work on a server with no AI turned on.
- **FR-033**: Users MUST be able to choose how new the jobs must be. Jobs known to be older are left out;
  jobs that show no date are kept and marked.

- **FR-034**: With typed job titles, posts that do not offer one of them MUST be left out by rules in the
  browser, without an AI, and the number left out MUST be shown. Posts that only mention it come last.

- **FR-035**: Posts about a job in another country than the chosen place MUST be left out and counted. Posts that
  do not say where the job is MUST be kept, marked and listed later.
- **FR-036**: On Facebook, in automatic mode, the agent goes through these in one tab: searches, the user's groups,
  public groups whose name fits the job and the place, and the user's home page. It MUST never join a group. This MUST be said
  before Start. Outside search pages, only posts that offer a job may leave the page.
- **FR-038**: No search goes back more than 90 days.
- **FR-037**: Each page gets a short look first. The agent stays only while new fitting posts appear, and leaves
  when most posts are older than the chosen range. Groups with fitting posts are searched for the other titles too.

### Key Entities

- **Search plan**: job titles, skills, search words and location, made from the CV and edited by the
  user.
- **Board session**: one board with its type (ads or posts), mode, time limit, status and job count.
- **Found item**: a job ad or post with the details and link read from the page.
- **Fit judgement**: the label, reason and verified quote for a found item.
- **Agent step**: one allowed action chosen for a session.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A user can go from CV upload to running sessions in under 2 minutes.
- **SC-002**: The first judged job appears within 45 seconds of Start on a board that is reachable.
- **SC-003**: In a hand-checked sample of at least 50 items, 80% or more of the strong fits are ones
  the reviewer agrees with.
- **SC-004**: In the same sample, no more than 10% of the jobs the reviewer sees as good are
  labelled no fit.
- **SC-005**: 100% of listed jobs link to a real item seen on the board, and 100% of shown quotes
  exist in that item.
- **SC-006**: Sessions end within 10 seconds of their time limit or of pressing Stop.
- **SC-007**: In all test runs, including hostile posts, no action outside the allowed list happens.
- **SC-008**: No CV or job text is found in server logs or storage after test runs.

## Assumptions

- "nukargulf" in the original request means NaukriGulf.
- Users are on a desktop computer. Phones are out of scope.
- Not every board has posts. The choice is shown only where it works.
- Without login, some boards may show little or nothing, mainly Facebook. CVFit says so instead of
  showing an empty list without a reason.
- Board pages change over time, so each board needs upkeep.
- Boards may restrict automated browsing in their terms. The product owner accepts this risk for the
  product, and users are warned before using their own account.
- The user keeps CVFit open while sessions run.
- Out of scope: applying to jobs, saved searches, alerts, scheduled runs, history, interview prep
  and cover letters.
