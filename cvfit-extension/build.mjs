// Builds dist/firefox and dist/chrome from the same code.
// CVFIT_ORIGINS: comma-separated CVFit site origins the extension may talk to.
import { build } from 'esbuild';
import { copyFile, mkdir, rm, writeFile } from 'node:fs/promises';

const origins = (process.env.CVFIT_ORIGINS ?? 'http://localhost:4200').split(',').map((o) => new URL(o.trim()).origin);
// Chrome does not accept SVG icons.
const ICON_SIZES = [16, 32, 48, 128];
const { BOARD_MATCHES } = await loadBoards();

const base = {
  manifest_version: 3,
  name: 'CVFit Job Search',
  version: '0.1.0',
  description: 'Opens the job boards you choose and shows CVFit the jobs that appear on screen.',
  icons: Object.fromEntries(ICON_SIZES.map((s) => [s, `icon-${s}.png`])),
  permissions: ['scripting', 'storage', 'alarms'],
  // Asked board by board on the setup page, never all at once.
  optional_host_permissions: BOARD_MATCHES,
  options_ui: { page: 'setup.html', open_in_tab: true },
  // Match patterns ignore ports, so the bridge checks the exact origin again.
  content_scripts: [
    { matches: origins.map((o) => `${new URL(o).protocol}//${new URL(o).hostname}/*`), js: ['bridge.js'], run_at: 'document_start' },
  ],
};

const targets = {
  firefox: {
    ...base,
    background: { scripts: ['background.js'] },
    browser_specific_settings: {
      gecko: {
        id: 'job-search@cvfit.app',
        strict_min_version: '140.0',
        data_collection_permissions: { required: ['websiteContent'] },
      },
    },
  },
  chrome: { ...base, minimum_chrome_version: '120', background: { service_worker: 'background.js' } },
};

for (const [name, manifest] of Object.entries(targets)) {
  const outdir = `dist/${name}`;
  await rm(outdir, { recursive: true, force: true });
  await mkdir(outdir, { recursive: true });
  await build({
    entryPoints: { background: 'src/background/main.ts', bridge: 'src/bridge/main.ts', reader: 'src/boards/main.ts', setup: 'src/setup/main.ts' },
    bundle: true,
    format: 'iife',
    target: 'es2022',
    outdir,
    define: { __CVFIT_ORIGINS__: JSON.stringify(origins) },
  });
  await writeFile(`${outdir}/manifest.json`, JSON.stringify(manifest, null, 2));
  await copyFile('src/setup/setup.html', `${outdir}/setup.html`);
  for (const icon of Object.values(manifest.icons)) await copyFile(`icons/${icon}`, `${outdir}/${icon}`);
  console.log(`built ${outdir}`);
}

async function loadBoards() {
  const out = await build({ entryPoints: ['src/boards/boards.ts'], bundle: true, format: 'esm', write: false });
  return import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
}
