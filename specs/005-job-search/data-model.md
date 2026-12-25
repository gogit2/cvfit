# Data Model: Job Search

Nothing here is stored on the server. CVFit keeps it in page memory only.

## SearchPlan
| Field | Rules |
|---|---|
| profile | headline, years, skills, titles, languages; no contact details |
| searchTerms | 1–6, each 2–80 characters, from the CV, editable |
| location | optional, ≤ 100 characters, typed by the user |

## BoardSession (page)
| Field | Rules |
|---|---|
| board | WUZZUF, INDEED, NAUKRIGULF, BAYT, LINKEDIN, FACEBOOK |
| types | ADS, POSTS; at least one; POSTS only where supported |
| mode | INCOGNITO or OWN_ACCOUNT; LinkedIn and Facebook default to INCOGNITO |
| accountConsent | must be true for OWN_ACCOUNT |
| minutes | 1–30, default 5 |
| counters | steps ≤ 60, searches ≤ 6, pages ≤ 15, items ≤ 200 |
| status | see below |

```text
READY → OPENING → RUNNING ⇄ PAUSED (login, captcha, block)
RUNNING / PAUSED → DONE (time up, nothing new, stopped, window closed)
any → FAILED (page unreadable, permission missing, AI unavailable, usage limit)
```
Items are kept in DONE and FAILED. The timer keeps running while PAUSED.

## FoundItem (from the page, never from the AI)
| Field | Rules |
|---|---|
| id | board + the board's own id, or a hash of the link |
| type | AD or POST |
| title, company, place, date | optional; empty when missing |
| text | 1–2,000 characters |
| url | https and on the board's host |

## Judgement
| Field | Rules |
|---|---|
| itemId | must be in the batch |
| jobOpening | boolean; false means NO_FIT |
| label | STRONG_FIT, MAYBE, NO_FIT, or NOT_CHECKED (set by code only) |
| reason | ≤ 200 characters |
| quote | ≤ 300 characters; must be in the item's title, details or text |
| quoteVerified | set by code; false lowers STRONG_FIT to MAYBE |

## AgentStep
| Step | Data |
|---|---|
| SEARCH | index of an approved, unused search term |
| SCROLL | none |
| NEXT_PAGE | none |
| OPEN_JOB | an item id from this session |
| STOP | none |

## MergedResult (page)
One job with its items, all links and the best label. Order: STRONG_FIT, MAYBE, NOT_CHECKED, then
NO_FIT (hidden by default); newest first inside each label when a date is known.
