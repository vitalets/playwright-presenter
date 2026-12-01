/**
 * Writes `dist-bundle/presenter.js`: the whole library bundled into one
 * `async (page) => {…}` expression, which `playwright-cli run-code --filename` and Playwright MCP's
 * `browser_run_code_unsafe` evaluate as `(<code>)`. It's only evaluated at runtime, never imported, so it has no
 * types. It stays out of `dist/`, which `npm run build` clears. The skill's committed copy,
 * `skills/playwright-presenter/scripts/presenter.js`, is what users install (and the npm package ships as
 * `playwright-presenter/presenter.js`), so dev builds don't touch it: `npm run copy-to-skill` updates it for a
 * release, along with the skill's copy of `scripts/trim-video.mjs`. Run it with `npm run bundle`. `buildBundle()` is also used by `test/bundle/pw-cli-run.spec.ts`.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = new URL('../', import.meta.url);
const entryPoint = fileURLToPath(new URL('src/index.ts', root));
const out = fileURLToPath(new URL('dist-bundle/presenter.js', root));

if (import.meta.main) await main();

async function main(): Promise<void> {
  const code = await buildBundle();
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, code);
  console.log(`Bundled ${out} (${(code.length / 1024).toFixed(1)} KB).`);
}

/** Returns the run-code file's contents. */
export async function buildBundle(): Promise<string> {
  return buildCode(await runEsbuild());
}

/** Returns the bundled library, `var __presenter = (() => { … })();`, exposing `createPresenter`. */
async function runEsbuild(): Promise<string> {
  const result = await build({
    entryPoints: [entryPoint],
    bundle: true,
    format: 'iife',
    globalName: '__presenter',
    platform: 'neutral',
    target: 'es2022',
    minify: false,
    legalComments: 'none',
    charset: 'utf8',
    write: false,
    logLevel: 'warning',
  });
  const output = result.outputFiles[0];
  if (!output) throw new Error('esbuild produced no output');
  return output.text.trim();
}

/**
 * run-code wraps the code in `(...)`, evaluates it as a single function expression, and calls it with the current
 * `page` (see "Running code" in the playwright-cli skill docs, `references/running-code.md`). It's the only way the
 * file gets the page, and imports aren't allowed, so the bundle is inlined into the function body. Only `src/` may
 * be bundled: `@playwright/test` and other packages slipping in fail `test/bundle/pw-cli-run.spec.ts`.
 *
 * Each run-code call runs in a fresh context where only `page` carries state between calls, so the presenter is
 * attached to it as `page.presenter`. Loading the file again disposes the old presenter first, removing its pointer.
 * run-code prints the return value, so loading the file confirms it worked and lists the helpers for the agent.
 */
function buildCode(presenterCode: string): string {
  return [
    `/** playwright-presenter v${getPackageVersion()} (MIT). */`,
    `async (page) => {`,
    presenterCode,
    `await page.presenter?.dispose().catch(() => {});`,
    `page.presenter = await __presenter.createPresenter(page);`,
    `return ${JSON.stringify(buildInstalledMessage())};`,
    `}`,
    '',
  ].join('\n');
}

function buildInstalledMessage(): string {
  const helpers = [
    'showPage(caption)',
    'highlight(locator, caption, { issue, box })',
    'click(locator, caption)',
    'hover(locator, caption)',
    'fill(locator, text, caption)',
    'configure(options)',
  ];
  return `Installed page.presenter: ${helpers.join(', ')}.`;
}

function getPackageVersion(): string {
  const { version } = JSON.parse(readFileSync(new URL('package.json', root), 'utf8')) as { version: string };
  return version;
}
