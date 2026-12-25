# Quickstart: Checking Job Search

**Needs**: JDK 21, Maven, Node 22.22+, Firefox desktop, and an Anthropic key for live runs only.

```bash
cd cvfit-backend && mvn verify
cd cvfit-web && npm ci && npm test && npx ng build
cd cvfit-extension && npm ci && npm test && npm run build && npm run lint
# Live: start the backend and web app as in the root README, then
cd cvfit-extension && npm run start:firefox
```

| # | Check | Expected |
|---|---|---|
| J1 | Search plan from a sample CV, mocked AI | Terms come from the CV; no contact details in the prompt |
| J2 | Step with a fake quote | Strong fit becomes maybe |
| J3 | Step with a hostile post, unknown id or forbidden step | Rules hold; the default step is used |
| J4 | Missing consent, disabled board, limits reached | Clear error codes; job search limits are separate |
| J5 | Extension missing or private windows not allowed | Help is shown; plain links still work |
| J6 | Wuzzuf in a private window, 1 minute | Window opens, items arrive, window closes within 10 s of the limit |
| J7 | Stop, close the window, refresh CVFit | Session ends each time; windows close after a refresh |
| J8 | **Trial**: 3 CVs, at least 50 hand-checked items | SC-002 to SC-005 measured; cost, retries and blocks written down; go/no-go |
| J9 | Three boards, one blocked | Others continue; the message is clear |
| J10 | Merge, filters, no fit list | FR-023 to FR-025 hold; Arabic shows correctly |
| J11 | Send to Match and Power | Job text is filled in, or the user is asked to paste it |
| J12 | Own account | Cannot start without the warning tick |
| J13 | Login page or captcha | Session pauses; no attempt to get past it |
| J14 | Posts: hiring, looking for work, course ad | Only hiring posts are fits |
| J15 | Logs after all runs; Chrome and Edge | No CV or job text in logs; J5 to J7 pass there too |

Record results in `checklists/validation-run.md`. Mark anything not run, with the reason.
