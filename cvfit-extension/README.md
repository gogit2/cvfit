# CVFit Job Search extension

Opens the job boards the user chose on `/jobs`, reads the jobs on screen and passes them to CVFit.
It has no AI key and never clicks, types, applies or messages.

```bash
npm ci
npm test && npm run typecheck
npm run build            # dist/firefox and dist/chrome
npm run lint
npm run start:firefox    # opens Firefox with the extension and http://localhost:4200/jobs
```

**Install by hand in Firefox**: open `about:debugging#/runtime/this-firefox`, choose *Load Temporary
Add-on*, and pick `dist/firefox/manifest.json`. Then open `about:addons`, choose CVFit Job Search, and
set *Run in Private Windows* to *Allow*. In CVFit, press *Extension setup* and allow the boards you want.
A temporary add-on is removed when Firefox closes; a permanent one must be signed by Mozilla.

**Chrome or Edge**: open the extensions page, turn on developer mode, choose *Load unpacked* and pick
`dist/chrome`. Turn on *Allow in Incognito* (Edge: *InPrivate*). Reload CVFit.

For another CVFit address, build with `CVFIT_ORIGINS=https://cvfit.example npm run build`. The live site is:

```bash
CVFIT_ORIGINS=https://cvfit.up.railway.app npm run build
```

When a board changes its pages, update its rules in `src/boards/boards.ts` and the samples in `test/`.
