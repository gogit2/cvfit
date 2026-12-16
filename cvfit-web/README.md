# CvfitWeb

CVFit's web app: Angular 22 (standalone components, signals, zoneless) with Angular Material 3.
It was generated using [Angular CLI](https://github.com/angular/angular-cli) version 22.3.0.

## UI overview (feature 003)

- **Hero + wizard** (`src/app/features/hero`, `src/app/features/wizard`): Upload your CV → Paste the
  job description → Choose how to analyze → Your CV fit, plus "Run it with your AI" for the manual
  options. `core/wizard.store.ts` holds navigation (current step, visible steps, validity,
  error → step "Fix this" mapping); `core/analysis.store.ts` stays the single source of truth for the
  file, job description, option, consents, manual prompt/answer and results (memory only).
- **Stepper** (`shared/stepper`): `<nav aria-label="Progress"><ol>` with `aria-current="step"`;
  below 600 px it collapses to "Step N of M — Title" with a progress bar. Focus moves to each step's
  `<h2>` and a polite live region announces the step.
- **Drop zone** (`features/upload-dropzone`): drag and drop, click or Enter/Space to browse, one
  PDF/DOCX up to 5 MB, preview with Remove/Replace.
- **Results**: SVG score gauge (`features/results/score-gauge`, ≤ 1.2 s animation, none under
  reduced motion) and category bars banded Low < 50 / Medium 50–74 / High ≥ 75 with text labels.
  Result cards are rendered with `@defer`.
- **Theme**: Material 3 `mat.theme` with the violet (primary) and magenta (tertiary) palettes and
  the self-hosted Inter Variable font (`@fontsource-variable/inter`). Colors use CSS `light-dark()`;
  `html { color-scheme: light dark }` follows the device and `ThemeService`
  (`core/theme.service.ts`) sets `html[data-theme=light|dark]` for a manual choice from the header
  toggle (Light / Dark / System). The choice is the only value stored on the device
  (`localStorage['cvfit.theme']`). Design tokens (spacing, radii, shadows, score band colors) are in
  `src/styles/_tokens.scss`.

## Development server

To start a local development server, run:

```bash
ng serve   # proxies /api to http://localhost:8080 (proxy.conf.json)
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed. The initial bundle budget is 400 kB (warning) / 500 kB (error).

## Running unit tests

Unit tests run with Jest via `jest-preset-angular` (zoneless setup in `setup-jest.ts`). Component
specs also run automated accessibility checks with `jest-axe` (`toHaveNoViolations` is registered in
`setup-jest.ts`); jsdom cannot compute color contrast, so contrast is checked in the browser:

```bash
npm test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
