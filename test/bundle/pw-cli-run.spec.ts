import { execFile } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { promisify } from 'node:util';
import type { TestInfo } from '@playwright/test';
import { buildBundle } from '../../scripts/bundle.ts';
import { expect, test } from '../helpers.ts';

/** The `playwright` binary: `playwright cli` is playwright-cli, built in. */
const playwrightBin = createRequire(import.meta.url).resolve('@playwright/test/cli');

/**
 * Loads the single-file build with the real `playwright cli run-code` (what `playwright-cli run-code` runs) and runs
 * the helpers through it. run-code evaluates the file in a `vm` context with only `page` and a few globals, so anything
 * Node-only or from outside `src/` that the helpers reach fails here. See `docs/bundle.md`.
 */
test('runs the bundle with playwright cli run-code', async ({}, testInfo) => {
  const file = await writePresenterBundle(testInfo);
  const cli = createPlaywrightCli(`pw-cli-run-${testInfo.workerIndex}`);
  try {
    await cli.run('open', '--idle-timeout=120000');
    await openMockedPage(cli, 'cards');
    expect(await cli.runCode('--filename', file)).toMatch(/^Installed page\.presenter: /);
    const count = await cli.runCode(`async (page) => {
      const p = page.presenter;
      p.configure({ startPauseMs: 0, moveMs: 0, fadeMs: 0 });
      await p.highlightPageHeading('Invoice overview');
      await p.highlight(page.locator('.card'), 'Three invoices');
      await p.hover(page.getByRole('heading', { level: 1 }), 'Heading');
      await p.click(page.getByRole('button', { name: 'Approve' }), 'Approve');
      return await page.locator('#count').textContent();
    }`);
    expect(count).toBe('1');

    // Loading the file again replaces the presenter.
    await cli.runCode('async (page) => { page.previous = page.presenter; }');
    await cli.runCode('--filename', file);
    expect(await cli.runCode('async (page) => page.presenter !== page.previous')).toBe(true);
  } finally {
    await cli.run('close').catch(() => {});
  }
});

/** Runs `playwright cli` commands in one named browser session. */
function createPlaywrightCli(session: string) {
  const run = async (...args: string[]): Promise<string> => {
    const { stdout } = await promisify(execFile)(process.execPath, [
      playwrightBin,
      'cli',
      `-s=${session}`,
      ...args,
    ]).catch((error: { stdout?: string; message: string }) => {
      throw new Error(error.stdout || error.message);
    });
    return stdout;
  };
  /** Returns the value the code returned, parsed from the `### Result` section. */
  const runCode = async (...args: string[]): Promise<unknown> => {
    const result = /^### Result\n([\s\S]*?)(?=\n### |$)/m.exec(await run('run-code', ...args));
    return result?.[1] ? JSON.parse(result[1]) : undefined;
  };
  return { run, runCode };
}

type PlaywrightCli = ReturnType<typeof createPlaywrightCli>;

/**
 * Builds the bundle from the current `src/` and writes it to the test's output folder, because `run-code` loads code
 * from a file. Building here means the test never checks a stale `dist-bundle/presenter.js`, and writing elsewhere
 * leaves that file and the skill's committed copy untouched.
 */
async function writePresenterBundle(testInfo: TestInfo): Promise<string> {
  const file = testInfo.outputPath('presenter.js');
  await writeFile(file, await buildBundle());
  return file;
}

/** Opens `test/pages/<name>.html`, served by a route mock at `http://example.test/`: the CLI blocks `file:` URLs. */
async function openMockedPage(cli: PlaywrightCli, name: string): Promise<void> {
  const html = await readFile(new URL(`../pages/${name}.html`, import.meta.url), 'utf8');
  await cli.runCode(`async (page) => {
    const body = ${JSON.stringify(html)};
    await page.route('http://example.test/**', (route) => route.fulfill({ body, contentType: 'text/html' }));
    await page.goto('http://example.test/');
  }`);
}
