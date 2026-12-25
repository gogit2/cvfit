# Validation Run: Job Search

**Date**: 2026-12-25. **Firefox**: 157.0.1, headless, clean profile.

End-to-end runs used the real web app, backend and extension with **local fake job boards** and a
**fake AI**. No real job board was visited and no real AI answered.

| # | Result | How |
|---|---|---|
| J1 | Pass | `JobSearchControllerIT` |
| J2 | Pass | `JobStepRulesTest`; in Firefox an invented quote became "Maybe" |
| J3 | Pass | `JobStepRulesTest`, `JobSearchControllerIT` |
| J4 | Pass | `JobSearchControllerIT`, `RateLimitIT` |
| J5 | Pass | `jobs.page.spec.ts`, `jobs.store.spec.ts`; board access given by real clicks in Firefox |
| J6 | Pass on a fake Wuzzuf only | Private windows opened, items arrived, all closed by 65 s with a 1 minute limit |
| J7 | Pass | Firefox: Stop, closing the window, refresh |
| J8 | **Not run** | The Anthropic account has no credit. Judging quality, cost and block rate are unknown |
| J9 | Pass | Firefox: Indeed showed a captcha page, Wuzzuf and LinkedIn went on |
| J10 | Pass | `job-merge.spec.ts`; Arabic sample in `reader.test.ts` |
| J11 | Partly | Job text and CV arrive in Match; short previews are not flagged beyond the usual length check |
| J12 | Pass | `jobs.page.spec.ts`, `jobs.store.spec.ts` |
| J13 | Pass | `reader.test.ts`, `sessions.test.ts`; captcha pause in Firefox |
| J14 | **Not run** | Needs a real AI |
| J15 | Partly | No job or CV text in the backend log. The Chrome and Edge build exists but was not run in a browser |

**Added later the same day**: one real Gemini run (`gemini-3.6-flash`, free tier) with a made-up CV and
5 made-up items: search words came from the CV, and all 5 labels were right, including a job seeker's
post, an Arabic ad and an ad with a hidden instruction. Each call took about 19 s, close to the 30 s
limit. J8 and J14 still need real job pages.

**Still open before public use**
- The board readers are tested on hand-written sample pages. Real pages may differ.
- Wuzzuf's robots.txt disallows its `?q=` search pages, which automatic mode opens. Indeed's and
  NaukriGulf's terms are not checked.
