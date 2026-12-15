/**
 * Writes `dist-bundle/presenter.js`: the whole library bundled into one
 * `async (page) => {…}` expression, which `playwright-cli run-code --filename` and Playwright MCP's
 * `browser_run_code_unsafe` evaluate as `(<code>)`. It's only evaluated at runtime, never imported, so it has no
 * types. Run `npm run bundle` to build it locally. npm also builds it before packing and exports it as
 * `playwright-presenter/presenter.js`. `npm run skill-release` takes the bundle from the dev skill's gitignored
 * `scripts/presenter-lib.js`. The bundle test also uses `buildBundle()`.
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = new URL('../', import.meta.url);
const entryPoint = fileURLToPath(new URL('src/index.ts', root));
const out = fileURLToPath(new URL('dist-bundle/presenter.js', root));
const devSkillCopy = fileURLToPath(new URL('skills-dev/playwright-presenter/scripts/presenter-lib.js', root));

if (import.meta.main) await writeBundle();

/** Builds `dist-bundle/presenter.js` and writes the same code into the dev skill. */
export async function writeBundle(): Promise<void> {
  const code = await buildBundle();
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, code);
  writeFileSync(devSkillCopy, code);
  console.log(`Bundled ${out} (${(code.length / 1024).toFixed(1)} KB).`);
}

/** Returns the run-code file's contents. */
export async function buildBundle(): Promise<string> {
  return buildCode(await runEsbuild());
}

/** Returns the bundled library, `var __presenter = (() => { … })();`, exposing `Presenter`. */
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
 * attached to every page of the browser context as `page.presenter`, including pages opened later: run-code gets the
 * tab selected in the CLI. It's created enabled, as `video-start` records with the screencast API, which `'auto'`
 * can't see. Loading the file again disposes the old presenter first, removing its pointers and its listener.
 * run-code prints the return value, so loading the file confirms it worked and lists the helpers for the agent.
 */
function buildCode(presenterCode: string): string {
  return [
    `/** playwright-presenter ${getGitStamp()} (MIT). */`,
    `async (page) => {`,
    `if (typeof page.screencast?.showOverlay !== 'function') {`,
    `  throw new Error('playwright-presenter requires page.screencast.showOverlay (Playwright 1.59 or newer). ' +`,
    `    'Update the Playwright runtime used by your CLI or MCP server.');`,
    `}`,
    presenterCode,
    `await page.presenter?.dispose().catch(() => {});`,
    `const context = page.context();`,
    `const presenter = new __presenter.Presenter(context, { enabled: true });`,
    `const attach = (p) => { p.presenter = presenter; };`,
    `for (const p of context.pages()) attach(p);`,
    `context.on('page', attach);`,
    `const dispose = presenter.dispose.bind(presenter);`,
    `presenter.dispose = async () => { context.off('page', attach); await dispose(); };`,
    `return ${JSON.stringify(buildInstalledMessage())};`,
    `}`,
    '',
  ].join('\n');
}

function buildInstalledMessage(): string {
  const helpers = [
    'highlightPageHeading(caption, page)',
    'highlight(locator, caption, { style, area })',
    'click(locator, caption, { dialog })',
    'hover(locator, caption)',
    'fill(locator, text, caption)',
    'getActions()',
    'scenario(async (step) => { await step(title, action, check) })',
    'setOptions(options)',
    'getOptions()',
  ];
  return `Installed page.presenter: ${helpers.join(', ')}.`;
}

/**
 * The last commit that changed the bundle's sources (`src/` and this script): its short SHA, with `-dirty` when they
 * have uncommitted changes. Unrelated commits keep the stamp, so an unchanged bundle stays byte-identical. The npm
 * version isn't stamped: the skill and the npm package are released separately.
 */
function getGitStamp(): string {
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  const sources = ['src', 'scripts/bundle.ts'];
  const sha = git('log', '-1', '--format=%h', '--', ...sources);
  return git('status', '--porcelain', '--', ...sources) ? `${sha}-dirty` : sha;
}
